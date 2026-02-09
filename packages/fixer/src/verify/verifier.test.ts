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

const { mkdtemp, cp, rm, writeFile, readFile } = await import("node:fs/promises");
const { execa } = await import("execa");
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
    vi.mocked(execa).mockImplementation(async (cmd: string) => {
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
    vi.mocked(execa).mockImplementation(async (cmd: string) => {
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
    vi.mocked(execa).mockRejectedValue(new Error("patch failed"));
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
    vi.mocked(execa).mockRejectedValue(new Error("patch failed"));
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
    vi.mocked(execa).mockImplementation(async (cmd: string) => {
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
    vi.mocked(execa).mockImplementation(async (cmd: string) => {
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
    vi.mocked(execa).mockImplementation(async (cmd: string) => {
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
});
