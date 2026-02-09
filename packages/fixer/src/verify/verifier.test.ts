import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Finding } from "@clawsec/shared";

// Mock fs and execa
vi.mock("node:fs/promises", () => ({
  mkdtemp: vi.fn().mockResolvedValue("/tmp/clawsec-verify-mock"),
  cp: vi.fn().mockResolvedValue(undefined),
  rm: vi.fn().mockResolvedValue(undefined),
  writeFile: vi.fn().mockResolvedValue(undefined),
  readFile: vi.fn().mockResolvedValue(""),
}));

vi.mock("execa", () => ({
  execa: vi.fn(),
}));

const { mkdtemp, cp, rm, readFile } = await import("node:fs/promises");
const { execa: execaImport } = await import("execa");
const execa = execaImport as unknown as ReturnType<typeof vi.fn>;
const { verifyPatch } = await import("./verifier.js");

function makeFinding(overrides: Partial<Finding> = {}): Finding {
  return {
    id: "finding-001",
    scanId: "scan-001",
    engine: "semgrep",
    ruleId: "detect-eval",
    severity: "high",
    filePath: "src/app.ts",
    lineNumber: 42,
    title: "eval() usage",
    description: "Detected eval()",
    fixAvailable: false,
    estimatedLoc: 0,
    ...overrides,
  };
}

describe("verifyPatch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(mkdtemp).mockResolvedValue("/tmp/clawsec-verify-mock");
  });

  it("returns passed=true when patch resolves the finding", async () => {
    // Patch applies successfully
    execa.mockImplementation(async (cmd: string) => {
      if (cmd === "patch") {
        return { stdout: "", stderr: "", exitCode: 0 } as never;
      }
      // semgrep rescan: no findings
      if (cmd === "semgrep") {
        return {
          stdout: JSON.stringify({ results: [] }),
          stderr: "",
          exitCode: 0,
        } as never;
      }
      return { stdout: "", stderr: "", exitCode: 0 } as never;
    });

    const finding = makeFinding();
    const result = await verifyPatch(
      "--- a/src/app.ts\n+++ b/src/app.ts\n@@ -1 +1 @@\n-eval(x)\n+JSON.parse(x)\n",
      "/tmp/target",
      finding,
    );

    expect(result.passed).toBe(true);
    expect(result.details).toContain("finding resolved");
    expect(vi.mocked(cp)).toHaveBeenCalledWith(
      "/tmp/target",
      "/tmp/clawsec-verify-mock",
      { recursive: true },
    );
    expect(vi.mocked(rm)).toHaveBeenCalledWith(
      "/tmp/clawsec-verify-mock",
      { recursive: true, force: true },
    );
  });

  it("returns passed=false when finding still present after patch", async () => {
    // Patch applies successfully
    execa.mockImplementation(async (cmd: string) => {
      if (cmd === "patch") {
        return { stdout: "", stderr: "", exitCode: 0 } as never;
      }
      // semgrep rescan: finding still present
      if (cmd === "semgrep") {
        return {
          stdout: JSON.stringify({
            results: [
              {
                check_id: "detect-eval",
                path: "src/app.ts",
                start: { line: 42 },
                extra: {
                  severity: "WARNING",
                  message: "eval detected",
                },
              },
            ],
          }),
          stderr: "",
          exitCode: 0,
        } as never;
      }
      return { stdout: "", stderr: "", exitCode: 0 } as never;
    });

    const finding = makeFinding();
    const result = await verifyPatch("fake patch", "/tmp/target", finding);

    expect(result.passed).toBe(false);
    expect(result.details).toContain("still present");
  });

  it("returns passed=false when patch fails to apply", async () => {
    // patch command fails
    execa.mockRejectedValue(new Error("patch failed"));
    // Manual fallback: readFile returns a patch with a hunk that references
    // content not present in the target file, so applyHunk returns null
    vi.mocked(readFile).mockImplementation(async (_path: unknown) => {
      const p = String(_path);
      if (p.endsWith("fix.patch")) {
        return "--- a/src/app.ts\n+++ b/src/app.ts\n@@ -1 +1 @@\n-nonexistent line\n+replacement\n";
      }
      // Target file does not contain "nonexistent line", so applyHunk returns null
      return "actual file content\n";
    });

    const finding = makeFinding();
    const result = await verifyPatch("bad patch", "/tmp/target", finding);

    expect(result.passed).toBe(false);
    expect(result.details).toContain("Patch failed to apply");
  });

  it("cleans up temp directory even on failure", async () => {
    execa.mockRejectedValue(new Error("patch failed"));
    vi.mocked(readFile).mockImplementation(async (_path: unknown) => {
      const p = String(_path);
      if (p.endsWith("fix.patch")) {
        return "--- a/src/app.ts\n+++ b/src/app.ts\n@@ -1 +1 @@\n-missing\n+fix\n";
      }
      return "actual content\n";
    });

    const finding = makeFinding();
    await verifyPatch("bad patch", "/tmp/target", finding);

    expect(vi.mocked(rm)).toHaveBeenCalledWith(
      "/tmp/clawsec-verify-mock",
      { recursive: true, force: true },
    );
  });

  it("returns passed=true for unknown engine (optimistic pass)", async () => {
    // Patch applies successfully
    execa.mockImplementation(async (cmd: string) => {
      if (cmd === "patch") {
        return { stdout: "", stderr: "", exitCode: 0 } as never;
      }
      return { stdout: "", stderr: "", exitCode: 0 } as never;
    });

    const finding = makeFinding({ engine: "custom-engine" });
    const result = await verifyPatch("some patch", "/tmp/target", finding);

    expect(result.passed).toBe(true);
  });

  it("handles trivy engine rescan", async () => {
    execa.mockImplementation(async (cmd: string) => {
      if (cmd === "patch") {
        return { stdout: "", stderr: "", exitCode: 0 } as never;
      }
      if (cmd === "trivy") {
        return {
          stdout: JSON.stringify({ Results: [] }),
          stderr: "",
          exitCode: 0,
        } as never;
      }
      return { stdout: "", stderr: "", exitCode: 0 } as never;
    });

    const finding = makeFinding({ engine: "trivy", ruleId: "CVE-2023-1234" });
    const result = await verifyPatch("patch content", "/tmp/target", finding);

    expect(result.passed).toBe(true);
  });

  it("handles rescan failure gracefully", async () => {
    execa.mockImplementation(async (cmd: string) => {
      if (cmd === "patch") {
        return { stdout: "", stderr: "", exitCode: 0 } as never;
      }
      // semgrep rescan command returns invalid JSON
      if (cmd === "semgrep") {
        return {
          stdout: "not valid json",
          stderr: "",
          exitCode: 0,
        } as never;
      }
      return { stdout: "", stderr: "", exitCode: 0 } as never;
    });

    const finding = makeFinding();
    const result = await verifyPatch("patch content", "/tmp/target", finding);

    expect(result.passed).toBe(false);
    expect(result.details).toContain("Rescan failed");
  });

  it("handles bandit engine rescan with no findings", async () => {
    execa.mockImplementation(async (cmd: string) => {
      if (cmd === "patch") {
        return { stdout: "", stderr: "", exitCode: 0 } as never;
      }
      if (cmd === "bandit") {
        return {
          stdout: JSON.stringify({ results: [] }),
          stderr: "",
          exitCode: 0,
        } as never;
      }
      return { stdout: "", stderr: "", exitCode: 0 } as never;
    });

    const finding = makeFinding({ engine: "bandit", ruleId: "B101" });
    const result = await verifyPatch("patch content", "/tmp/target", finding);

    expect(result.passed).toBe(true);
    expect(result.details).toContain("finding resolved");
  });

  it("handles bandit engine rescan with finding still present", async () => {
    execa.mockImplementation(async (cmd: string) => {
      if (cmd === "patch") {
        return { stdout: "", stderr: "", exitCode: 0 } as never;
      }
      if (cmd === "bandit") {
        return {
          stdout: JSON.stringify({
            results: [
              {
                test_id: "B101",
                filename: "src/app.ts",
                line_number: 42,
                issue_severity: "HIGH",
                issue_text: "Use of assert detected",
                issue_cwe: { id: 703 },
              },
            ],
          }),
          stderr: "",
          exitCode: 0,
        } as never;
      }
      return { stdout: "", stderr: "", exitCode: 0 } as never;
    });

    const finding = makeFinding({
      engine: "bandit",
      ruleId: "B101",
      filePath: "src/app.ts",
      lineNumber: 42,
    });
    const result = await verifyPatch("patch content", "/tmp/target", finding);

    expect(result.passed).toBe(false);
    expect(result.details).toContain("still present");
    expect(result.rescanFindings).toBeDefined();
    expect(result.rescanFindings![0]!.cweId).toBe("CWE-703");
  });

  it("handles osv-scanner engine rescan with no findings", async () => {
    execa.mockImplementation(async (cmd: string) => {
      if (cmd === "patch") {
        return { stdout: "", stderr: "", exitCode: 0 } as never;
      }
      if (cmd === "osv-scanner") {
        return {
          stdout: JSON.stringify({ results: [] }),
          stderr: "",
          exitCode: 0,
        } as never;
      }
      return { stdout: "", stderr: "", exitCode: 0 } as never;
    });

    const finding = makeFinding({ engine: "osv-scanner", ruleId: "GHSA-abc" });
    const result = await verifyPatch("patch content", "/tmp/target", finding);

    expect(result.passed).toBe(true);
  });

  it("handles trivy rescan with findings still present", async () => {
    execa.mockImplementation(async (cmd: string) => {
      if (cmd === "patch") {
        return { stdout: "", stderr: "", exitCode: 0 } as never;
      }
      if (cmd === "trivy") {
        return {
          stdout: JSON.stringify({
            Results: [
              {
                Target: "src/app.ts",
                Vulnerabilities: [
                  {
                    VulnerabilityID: "CVE-2023-1234",
                    Severity: "HIGH",
                    Title: "CVE Title",
                    Description: "CVE Desc",
                    PkgName: "lodash",
                  },
                ],
              },
            ],
          }),
          stderr: "",
          exitCode: 0,
        } as never;
      }
      return { stdout: "", stderr: "", exitCode: 0 } as never;
    });

    const finding = makeFinding({
      engine: "trivy",
      ruleId: "CVE-2023-1234",
      filePath: "src/app.ts",
      lineNumber: 0,
    });
    const result = await verifyPatch("patch content", "/tmp/target", finding);

    expect(result.passed).toBe(false);
    expect(result.details).toContain("still present");
  });

  it("falls back to manual patch when patch command fails but hunk matches", async () => {
    const callCount = { patch: 0 };
    execa.mockImplementation(async (cmd: string) => {
      if (cmd === "patch") {
        callCount.patch++;
        throw new Error("patch command not found");
      }
      if (cmd === "semgrep") {
        return {
          stdout: JSON.stringify({ results: [] }),
          stderr: "",
          exitCode: 0,
        } as never;
      }
      return { stdout: "", stderr: "", exitCode: 0 } as never;
    });

    vi.mocked(readFile).mockImplementation(async (_path: unknown) => {
      const p = String(_path);
      if (p.endsWith("fix.patch")) {
        return "--- a/src/app.ts\n+++ b/src/app.ts\n@@ -1 +1 @@\n-eval(x)\n+JSON.parse(x)\n";
      }
      return "some code\neval(x)\nmore code\n";
    });

    const finding = makeFinding();
    const result = await verifyPatch(
      "--- a/src/app.ts\n+++ b/src/app.ts\n@@ -1 +1 @@\n-eval(x)\n+JSON.parse(x)\n",
      "/tmp/target",
      finding,
    );

    expect(callCount.patch).toBe(1);
    expect(result.passed).toBe(true);
  });

  it("handles rescan exception (not JSON parse error)", async () => {
    execa.mockImplementation(async (cmd: string) => {
      if (cmd === "patch") {
        return { stdout: "", stderr: "", exitCode: 0 } as never;
      }
      if (cmd === "semgrep") {
        throw new Error("semgrep binary not found");
      }
      return { stdout: "", stderr: "", exitCode: 0 } as never;
    });

    const finding = makeFinding();
    const result = await verifyPatch("patch content", "/tmp/target", finding);

    expect(result.passed).toBe(false);
    expect(result.details).toContain("Rescan failed");
    expect(result.details).toContain("semgrep binary not found");
  });

  it("returns rescanFindings when patch resolves the original finding", async () => {
    execa.mockImplementation(async (cmd: string) => {
      if (cmd === "patch") {
        return { stdout: "", stderr: "", exitCode: 0 } as never;
      }
      if (cmd === "semgrep") {
        return {
          stdout: JSON.stringify({
            results: [
              {
                check_id: "different-rule",
                path: "src/other.ts",
                start: { line: 99 },
                extra: {
                  severity: "WARNING",
                  message: "Other issue",
                },
              },
            ],
          }),
          stderr: "",
          exitCode: 0,
        } as never;
      }
      return { stdout: "", stderr: "", exitCode: 0 } as never;
    });

    const finding = makeFinding();
    const result = await verifyPatch("patch content", "/tmp/target", finding);

    expect(result.passed).toBe(true);
    expect(result.rescanFindings).toHaveLength(1);
    expect(result.rescanFindings![0]!.ruleId).toBe("different-rule");
  });

  it("handles trivy misconfigurations in rescan output", async () => {
    execa.mockImplementation(async (cmd: string) => {
      if (cmd === "patch") {
        return { stdout: "", stderr: "", exitCode: 0 } as never;
      }
      if (cmd === "trivy") {
        return {
          stdout: JSON.stringify({
            Results: [
              {
                Target: "Dockerfile",
                Misconfigurations: [
                  {
                    ID: "DS001",
                    Severity: "MEDIUM",
                    Title: "Root user",
                    Description: "Running as root",
                  },
                ],
              },
            ],
          }),
          stderr: "",
          exitCode: 0,
        } as never;
      }
      return { stdout: "", stderr: "", exitCode: 0 } as never;
    });

    const finding = makeFinding({
      engine: "trivy",
      ruleId: "DS002",
      filePath: "Dockerfile",
      lineNumber: 0,
    });
    const result = await verifyPatch("patch content", "/tmp/target", finding);

    expect(result.passed).toBe(true);
    expect(result.rescanFindings).toHaveLength(1);
    expect(result.rescanFindings![0]!.ruleId).toBe("DS001");
  });
});
