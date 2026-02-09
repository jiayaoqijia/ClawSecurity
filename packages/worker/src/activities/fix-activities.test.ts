import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Finding } from "@clawsec/shared";

// Mock log-publisher before importing the module
vi.mock("../log-publisher.js", () => ({
  publishLog: vi.fn(),
}));

// Mock worker load tracking
vi.mock("../worker.js", () => ({
  incrementLoad: vi.fn(),
  decrementLoad: vi.fn(),
}));

const mockDownload = vi.fn();

// Mock sandbox module
vi.mock("../sandbox/index.js", () => ({
  createSandboxProvider: vi.fn().mockResolvedValue({
    exec: vi.fn(),
    upload: vi.fn(),
    download: mockDownload,
    destroy: vi.fn(),
  }),
}));

// Mock @clawsec/fixer
vi.mock("@clawsec/fixer", () => ({
  generatePatch: vi.fn(),
  verifyPatch: vi.fn(),
  quoteFromDiff: vi.fn(),
}));

const { generatePatch: genPatch, verifyPatch: verPatch, quoteFromDiff } =
  await import("@clawsec/fixer");
const {
  readSourceFile,
  generatePatch,
  verifyPatch,
  calculatePrice,
} = await import("./fix-activities.js");

describe("readSourceFile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("builds a finding from provided data and reads source via sandbox", async () => {
    mockDownload.mockResolvedValue("const x = 1;");

    const result = await readSourceFile("f-001", "s-001", {
      engine: "semgrep",
      ruleId: "xss-001",
      severity: "high",
      filePath: "src/app.ts",
      lineNumber: 10,
      title: "XSS vuln",
      description: "Found XSS",
      fixAvailable: true,
      estimatedLoc: 5,
    });

    expect(result.finding.id).toBe("f-001");
    expect(result.finding.scanId).toBe("s-001");
    expect(result.finding.ruleId).toBe("xss-001");
    expect(result.sourceCode).toBe("const x = 1;");
    expect(result.filePath).toBe("src/app.ts");
    expect(mockDownload).toHaveBeenCalledWith("src/app.ts");
  });

  it("uses defaults when findingData is not provided", async () => {
    const result = await readSourceFile("f-002", "s-002");

    expect(result.finding.engine).toBe("semgrep");
    expect(result.finding.ruleId).toBe("unknown");
    expect(result.finding.severity).toBe("medium");
    expect(result.finding.filePath).toBe("");
    expect(result.sourceCode).toBe("");
  });

  it("returns empty source when filePath is empty", async () => {
    const result = await readSourceFile("f-003", "s-003", {
      engine: "bandit",
      ruleId: "B101",
      severity: "low",
      filePath: "",
      lineNumber: 0,
      title: "Assert used",
      description: "Assert detected",
      fixAvailable: false,
      estimatedLoc: 0,
    });

    expect(result.sourceCode).toBe("");
    expect(mockDownload).not.toHaveBeenCalled();
  });

  it("propagates file read errors", async () => {
    mockDownload.mockRejectedValue(new Error("ENOENT"));

    await expect(
      readSourceFile("f-004", "s-004", {
        engine: "semgrep",
        ruleId: "r1",
        severity: "high",
        filePath: "/nonexistent/file.ts",
        lineNumber: 1,
        title: "Test",
        description: "Test",
        fixAvailable: false,
        estimatedLoc: 0,
      }),
    ).rejects.toThrow("ENOENT");
  });
});

describe("generatePatch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("delegates to @clawsec/fixer generatePatch", async () => {
    const mockResult = {
      patch: "--- a/f.ts\n+++ b/f.ts",
      confidence: "high" as const,
      description: "Fixed it",
    };
    vi.mocked(genPatch).mockResolvedValue(mockResult);

    const finding: Finding = {
      id: "f1",
      scanId: "s1",
      engine: "semgrep",
      ruleId: "xss",
      severity: "high",
      filePath: "src/app.ts",
      lineNumber: 1,
      title: "XSS",
      description: "XSS found",
      fixAvailable: true,
      estimatedLoc: 1,
    };

    const result = await generatePatch(finding, "const x = 1;", "src/app.ts");

    expect(result).toEqual(mockResult);
    expect(genPatch).toHaveBeenCalledWith(finding, "const x = 1;", "src/app.ts");
  });
});

describe("verifyPatch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("delegates to @clawsec/fixer verifyPatch with dirname of filePath", async () => {
    const mockResult = { passed: true, details: "OK" };
    vi.mocked(verPatch).mockResolvedValue(mockResult);

    const finding: Finding = {
      id: "f1",
      scanId: "s1",
      engine: "semgrep",
      ruleId: "r1",
      severity: "high",
      filePath: "src/app.ts",
      lineNumber: 1,
      title: "Test",
      description: "Test",
      fixAvailable: false,
      estimatedLoc: 0,
    };

    const result = await verifyPatch("patch content", "src/app.ts", finding);

    expect(result).toEqual(mockResult);
    expect(verPatch).toHaveBeenCalledWith("patch content", "src", finding);
  });
});

describe("calculatePrice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("delegates to @clawsec/fixer quoteFromDiff", async () => {
    const mockQuote = { locCount: 10, priceCents: 10, currency: "usd" as const };
    vi.mocked(quoteFromDiff).mockReturnValue(mockQuote);

    const result = await calculatePrice("some diff");

    expect(result).toEqual(mockQuote);
    expect(quoteFromDiff).toHaveBeenCalledWith("some diff");
  });
});
