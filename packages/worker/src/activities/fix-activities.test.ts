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

  it("handles empty diff", async () => {
    const mockQuote = { locCount: 0, priceCents: 0, currency: "usd" as const };
    vi.mocked(quoteFromDiff).mockReturnValue(mockQuote);

    const result = await calculatePrice("");

    expect(result.locCount).toBe(0);
    expect(result.priceCents).toBe(0);
  });
});

describe("readSourceFile edge cases", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("publishes logs when jobId is provided", async () => {
    const { publishLog } = await import("../log-publisher.js");
    mockDownload.mockResolvedValue("source content");

    await readSourceFile("f-010", "s-010", {
      engine: "semgrep",
      ruleId: "r1",
      severity: "high",
      filePath: "src/app.ts",
      lineNumber: 1,
      title: "Test",
      description: "Test",
      fixAvailable: false,
      estimatedLoc: 0,
    }, "job-100");

    expect(publishLog).toHaveBeenCalledWith(
      "job-100",
      "readSourceFile",
      "info",
      expect.stringContaining("Reading source"),
    );
    expect(publishLog).toHaveBeenCalledWith(
      "job-100",
      "readSourceFile",
      "info",
      expect.stringContaining("Source loaded"),
    );
  });
});

describe("generatePatch edge cases", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("publishes logs when jobId is provided", async () => {
    const { publishLog } = await import("../log-publisher.js");
    vi.mocked(genPatch).mockResolvedValue({
      patch: "diff content",
      confidence: "high",
      description: "Fixed",
    });

    const finding: Finding = {
      id: "f1", scanId: "s1", engine: "semgrep",
      ruleId: "xss", severity: "high",
      filePath: "src/app.ts", lineNumber: 1,
      title: "XSS", description: "XSS found",
      fixAvailable: true, estimatedLoc: 1,
    };

    await generatePatch(finding, "code", "src/app.ts", "job-200");

    expect(publishLog).toHaveBeenCalledWith(
      "job-200",
      "generatePatch",
      "info",
      expect.stringContaining("Generating patch"),
    );
    expect(publishLog).toHaveBeenCalledWith(
      "job-200",
      "generatePatch",
      "info",
      expect.stringContaining("Patch generated"),
    );
  });

  it("propagates fixer errors", async () => {
    vi.mocked(genPatch).mockRejectedValue(new Error("Fixer crashed"));

    const finding: Finding = {
      id: "f1", scanId: "s1", engine: "semgrep",
      ruleId: "r1", severity: "high",
      filePath: "src/app.ts", lineNumber: 1,
      title: "Test", description: "Test",
      fixAvailable: false, estimatedLoc: 0,
    };

    await expect(generatePatch(finding, "code", "src/app.ts")).rejects.toThrow("Fixer crashed");
  });
});

describe("verifyPatch edge cases", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("publishes warn log when verification fails", async () => {
    const { publishLog } = await import("../log-publisher.js");
    vi.mocked(verPatch).mockResolvedValue({ passed: false, details: "Failed" });

    const finding: Finding = {
      id: "f1", scanId: "s1", engine: "semgrep",
      ruleId: "r1", severity: "high",
      filePath: "src/app.ts", lineNumber: 1,
      title: "Test", description: "Test",
      fixAvailable: false, estimatedLoc: 0,
    };

    await verifyPatch("patch", "src/app.ts", finding, "job-300");

    expect(publishLog).toHaveBeenCalledWith(
      "job-300",
      "verifyPatch",
      "warn",
      expect.stringContaining("failed"),
    );
  });

  it("publishes info log when verification passes", async () => {
    const { publishLog } = await import("../log-publisher.js");
    vi.mocked(verPatch).mockResolvedValue({ passed: true, details: "OK" });

    const finding: Finding = {
      id: "f1", scanId: "s1", engine: "semgrep",
      ruleId: "r1", severity: "high",
      filePath: "src/app.ts", lineNumber: 1,
      title: "Test", description: "Test",
      fixAvailable: false, estimatedLoc: 0,
    };

    await verifyPatch("patch", "src/app.ts", finding, "job-301");

    expect(publishLog).toHaveBeenCalledWith(
      "job-301",
      "verifyPatch",
      "info",
      expect.stringContaining("passed"),
    );
  });
});
