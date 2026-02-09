import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Finding } from "@clawsec/shared";

// Mock dependencies
vi.mock("@clawsec/shared", () => ({
  generateId: vi.fn().mockReturnValue("fix-test-001"),
}));

vi.mock("./patch/generator.js", () => ({
  generatePatch: vi.fn(),
}));

vi.mock("./verify/verifier.js", () => ({
  verifyPatch: vi.fn(),
}));

vi.mock("./pricing/loc-counter.js", () => ({
  quoteFromDiff: vi.fn(),
}));

vi.mock("./preview/redactor.js", () => ({
  redactPatch: vi.fn(),
}));

const { generatePatch } = await import("./patch/generator.js");
const { verifyPatch } = await import("./verify/verifier.js");
const { quoteFromDiff } = await import("./pricing/loc-counter.js");
const { redactPatch } = await import("./preview/redactor.js");
const { createFix } = await import("./service.js");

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

describe("createFix", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default happy-path mocks
    vi.mocked(generatePatch).mockResolvedValue({
      patch: "--- a/src/app.ts\n+++ b/src/app.ts\n@@ -1 +1 @@\n-eval(x)\n+JSON.parse(x)",
      confidence: "high",
      description: "Replace eval with JSON.parse",
    });

    vi.mocked(verifyPatch).mockResolvedValue({
      passed: true,
      details: "Patch verified: finding resolved.",
      rescanFindings: [],
    });

    vi.mocked(quoteFromDiff).mockReturnValue({
      locCount: 2,
      priceCents: 2,
      currency: "usd",
    });

    vi.mocked(redactPatch).mockReturnValue("@@@ REDACTED @@@");
  });

  it("orchestrates the full fix pipeline without verification (no targetDir)", async () => {
    const finding = makeFinding();
    const result = await createFix(finding, 'const x = eval("1+1");');

    expect(result.fixId).toBe("fix-test-001");
    expect(result.patch).toContain("eval(x)");
    expect(result.redactedPatch).toBe("@@@ REDACTED @@@");
    expect(result.locCount).toBe(2);
    expect(result.priceCents).toBe(2);
    expect(result.verified).toBe(false);
    expect(result.confidence).toBe("high");

    expect(vi.mocked(generatePatch)).toHaveBeenCalledWith(
      finding,
      'const x = eval("1+1");',
      "src/app.ts",
    );
    expect(vi.mocked(verifyPatch)).not.toHaveBeenCalled();
  });

  it("verifies patch when targetDir is provided", async () => {
    const finding = makeFinding();
    const result = await createFix(
      finding,
      'const x = eval("1+1");',
      "/tmp/repo",
    );

    expect(result.verified).toBe(true);
    expect(vi.mocked(verifyPatch)).toHaveBeenCalledWith(
      expect.stringContaining("eval(x)"),
      "/tmp/repo",
      finding,
    );
  });

  it("sets verified=false when verification fails", async () => {
    vi.mocked(verifyPatch).mockResolvedValue({
      passed: false,
      details: "Finding still present.",
    });

    const finding = makeFinding();
    const result = await createFix(
      finding,
      'const x = eval("1+1");',
      "/tmp/repo",
    );

    expect(result.verified).toBe(false);
  });

  it("uses correct confidence from patch generator", async () => {
    vi.mocked(generatePatch).mockResolvedValue({
      patch: "--- a/f.ts\n+++ b/f.ts",
      confidence: "low",
      description: "No fix available",
    });

    const finding = makeFinding();
    const result = await createFix(finding, "some code");

    expect(result.confidence).toBe("low");
  });

  it("prices based on patch LOC", async () => {
    vi.mocked(quoteFromDiff).mockReturnValue({
      locCount: 50,
      priceCents: 50,
      currency: "usd",
    });

    const finding = makeFinding();
    const result = await createFix(finding, "code");

    expect(result.locCount).toBe(50);
    expect(result.priceCents).toBe(50);
  });

  it("passes the patch through redactor for preview", async () => {
    const finding = makeFinding();
    await createFix(finding, "code");

    expect(vi.mocked(redactPatch)).toHaveBeenCalledWith(
      expect.any(String),
    );
  });

  it("skips verification when patch is empty string", async () => {
    vi.mocked(generatePatch).mockResolvedValue({
      patch: "",
      confidence: "low",
      description: "No fix",
    });

    const finding = makeFinding();
    const result = await createFix(finding, "code", "/tmp/repo");

    // Empty patch -> falsy, so verify should not be called
    expect(result.verified).toBe(false);
    expect(vi.mocked(verifyPatch)).not.toHaveBeenCalled();
  });
});
