import { describe, it, expect, vi, beforeEach } from "vitest";
import { createHmac } from "node:crypto";

// Mock the scan service
vi.mock("./scan-service.js", () => ({
  createScan: vi.fn(),
}));

const { createScan } = await import("./scan-service.js");
const {
  verifyWebhookSignature,
  handlePushEvent,
  handlePullRequestEvent,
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
});
