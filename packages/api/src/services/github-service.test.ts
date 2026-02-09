import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createHmac } from "node:crypto";
import type { Finding } from "@clawsec/shared";

// Mock the scan service
vi.mock("./scan-service.js", () => ({
  createScan: vi.fn(),
}));

const { createScan } = await import("./scan-service.js");
const {
  verifyWebhookSignature,
  handlePushEvent,
  handlePullRequestEvent,
  formatFindingsComment,
  postPRComment,
} = await import("./github-service.js");

function sign(payload: string, secret: string): string {
  const hmac = createHmac("sha256", secret).update(payload).digest("hex");
  return `sha256=${hmac}`;
}

describe("github-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("verifyWebhookSignature", () => {
    const secret = "test-webhook-secret";

    it("returns true for valid signature", () => {
      const payload = '{"action":"push"}';
      const signature = sign(payload, secret);
      expect(verifyWebhookSignature(payload, signature, secret)).toBe(true);
    });

    it("returns false for invalid signature", () => {
      const payload = '{"action":"push"}';
      const signature = "sha256=0000000000000000000000000000000000000000000000000000000000000000";
      expect(verifyWebhookSignature(payload, signature, secret)).toBe(false);
    });

    it("returns false when signature does not start with sha256=", () => {
      const payload = '{"action":"push"}';
      const signature = "md5=abc123";
      expect(verifyWebhookSignature(payload, signature, secret)).toBe(false);
    });

    it("returns false for tampered payload", () => {
      const payload = '{"action":"push"}';
      const signature = sign(payload, secret);
      const tamperedPayload = '{"action":"tampered"}';
      expect(verifyWebhookSignature(tamperedPayload, signature, secret)).toBe(false);
    });

    it("returns false for wrong secret", () => {
      const payload = '{"action":"push"}';
      const signature = sign(payload, secret);
      expect(verifyWebhookSignature(payload, signature, "wrong-secret")).toBe(false);
    });

    it("returns false for empty signature after prefix", () => {
      const payload = '{"action":"push"}';
      expect(verifyWebhookSignature(payload, "sha256=", secret)).toBe(false);
    });

    it("handles large payloads", () => {
      const payload = JSON.stringify({ data: "x".repeat(10000) });
      const signature = sign(payload, secret);
      expect(verifyWebhookSignature(payload, signature, secret)).toBe(true);
    });
  });

  describe("handlePushEvent", () => {
    it("creates a scan for the repo clone URL", async () => {
      vi.mocked(createScan).mockResolvedValue({
        id: "scan-push-001",
        status: "queued",
        repoUrl: "https://github.com/test/repo.git",
      });

      const result = await handlePushEvent({
        ref: "refs/heads/main",
        repository: {
          clone_url: "https://github.com/test/repo.git",
          full_name: "test/repo",
        },
        after: "abc123",
      });

      expect(result.scanId).toBe("scan-push-001");
      expect(createScan).toHaveBeenCalledWith("https://github.com/test/repo.git");
    });
  });

  describe("handlePullRequestEvent", () => {
    it("creates a scan and returns PR number", async () => {
      vi.mocked(createScan).mockResolvedValue({
        id: "scan-pr-001",
        status: "queued",
        repoUrl: "https://github.com/test/repo.git",
      });

      const result = await handlePullRequestEvent({
        action: "opened",
        number: 42,
        pull_request: { head: { sha: "def456" } },
        repository: {
          clone_url: "https://github.com/test/repo.git",
          full_name: "test/repo",
        },
      });

      expect(result.scanId).toBe("scan-pr-001");
      expect(result.prNumber).toBe(42);
      expect(createScan).toHaveBeenCalledWith("https://github.com/test/repo.git");
    });
  });

  describe("formatFindingsComment", () => {
    it("returns clean message for empty findings", () => {
      const comment = formatFindingsComment([]);
      expect(comment).toContain("No security issues found");
      expect(comment).toContain("ClawSecurity Scan");
    });

    it("formats a single finding with severity badge", () => {
      const findings: Finding[] = [
        {
          id: "f1",
          scanId: "s1",
          engine: "semgrep",
          ruleId: "sql-injection",
          severity: "critical",
          filePath: "src/db.ts",
          lineNumber: 42,
          title: "SQL Injection",
          description: "Unsanitized input in query",
          fixAvailable: true,
          estimatedLoc: 5,
        },
      ];
      const comment = formatFindingsComment(findings);
      expect(comment).toContain("Critical");
      expect(comment).toContain("`src/db.ts:42`");
      expect(comment).toContain("sql-injection");
      expect(comment).toContain("SQL Injection");
      expect(comment).toContain("**1** security issue");
      expect(comment).not.toContain("issues");
    });

    it("formats multiple findings with different severities", () => {
      const findings: Finding[] = [
        {
          id: "f1",
          scanId: "s1",
          engine: "semgrep",
          ruleId: "xss-dom",
          severity: "high",
          filePath: "src/app.ts",
          lineNumber: 10,
          title: "XSS Vulnerability",
          description: "DOM-based XSS",
          fixAvailable: true,
          estimatedLoc: 3,
        },
        {
          id: "f2",
          scanId: "s1",
          engine: "trivy",
          ruleId: "outdated-dep",
          severity: "low",
          filePath: "package.json",
          lineNumber: 15,
          title: "Outdated Dependency",
          description: "Version out of date",
          fixAvailable: false,
          estimatedLoc: 1,
        },
        {
          id: "f3",
          scanId: "s1",
          engine: "semgrep",
          ruleId: "hardcoded-secret",
          severity: "medium",
          filePath: "src/config.ts",
          lineNumber: 8,
          title: "Hardcoded Secret",
          description: "Secret in source",
          fixAvailable: true,
          estimatedLoc: 2,
        },
      ];
      const comment = formatFindingsComment(findings);
      expect(comment).toContain("**3** security issues");
      expect(comment).toContain("High");
      expect(comment).toContain("Low");
      expect(comment).toContain("Medium");
      expect(comment).toContain("ClawSecurity");
    });

    it("handles unknown severity gracefully", () => {
      const findings: Finding[] = [
        {
          id: "f1",
          scanId: "s1",
          engine: "custom",
          ruleId: "test-rule",
          severity: "info",
          filePath: "test.ts",
          lineNumber: 1,
          title: "Info Issue",
          description: "Informational",
          fixAvailable: false,
          estimatedLoc: 1,
        },
      ];
      const comment = formatFindingsComment(findings);
      // Falls back to raw severity string
      expect(comment).toContain("info");
    });
  });

  describe("postPRComment", () => {
    const originalFetch = globalThis.fetch;

    afterEach(() => {
      globalThis.fetch = originalFetch;
    });

    it("posts comment to correct GitHub API URL with auth headers", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 201,
      });
      globalThis.fetch = mockFetch;

      const result = await postPRComment({
        owner: "acme",
        repo: "widgets",
        prNumber: 7,
        findings: [],
        accessToken: "ghp_testtoken123",
      });

      expect(result).toBe(true);
      expect(mockFetch).toHaveBeenCalledOnce();
      const [url, init] = mockFetch.mock.calls[0]!;
      expect(url).toBe(
        "https://api.github.com/repos/acme/widgets/issues/7/comments",
      );
      expect(init.method).toBe("POST");
      expect(init.headers.Authorization).toBe("token ghp_testtoken123");
      expect(init.headers.Accept).toBe("application/vnd.github.v3+json");

      const body = JSON.parse(init.body);
      expect(body.body).toContain("No security issues found");
    });

    it("sends formatted findings in request body", async () => {
      const mockFetch = vi.fn().mockResolvedValue({ ok: true, status: 201 });
      globalThis.fetch = mockFetch;

      const findings: Finding[] = [
        {
          id: "f1",
          scanId: "s1",
          engine: "semgrep",
          ruleId: "sqli",
          severity: "critical",
          filePath: "db.ts",
          lineNumber: 99,
          title: "SQL Injection",
          description: "Bad query",
          fixAvailable: true,
          estimatedLoc: 5,
        },
      ];

      await postPRComment({
        owner: "org",
        repo: "app",
        prNumber: 3,
        findings,
        accessToken: "tok",
      });

      const body = JSON.parse(mockFetch.mock.calls[0]![1].body);
      expect(body.body).toContain("Critical");
      expect(body.body).toContain("`db.ts:99`");
      expect(body.body).toContain("sqli");
    });

    it("returns false on API error without throwing", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        statusText: "Forbidden",
      });
      globalThis.fetch = mockFetch;

      const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const result = await postPRComment({
        owner: "org",
        repo: "app",
        prNumber: 1,
        findings: [],
        accessToken: "bad-token",
      });

      expect(result).toBe(false);
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining("Failed to post PR comment"),
      );
      consoleSpy.mockRestore();
    });

    it("returns false on network error without throwing", async () => {
      const mockFetch = vi
        .fn()
        .mockRejectedValue(new Error("Network unreachable"));
      globalThis.fetch = mockFetch;

      const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const result = await postPRComment({
        owner: "org",
        repo: "app",
        prNumber: 1,
        findings: [],
        accessToken: "tok",
      });

      expect(result).toBe(false);
      expect(consoleSpy).toHaveBeenCalledWith(
        "Error posting PR comment:",
        expect.any(Error),
      );
      consoleSpy.mockRestore();
    });
  });
});
