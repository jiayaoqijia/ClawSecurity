import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock @temporalio/workflow
const mockSetHandler = vi.fn();
vi.mock("@temporalio/workflow", () => ({
  proxyActivities: vi.fn(() => ({
    readSourceFile: vi.fn(),
    generatePatch: vi.fn(),
    verifyPatch: vi.fn(),
    calculatePrice: vi.fn(),
  })),
  defineQuery: vi.fn().mockReturnValue("getFixProgress"),
  setHandler: mockSetHandler,
}));

// We need to get references to the mocked activity functions
const { proxyActivities } = await import("@temporalio/workflow");
const activities = vi.mocked(proxyActivities)({} as never) as unknown as {
  readSourceFile: ReturnType<typeof vi.fn>;
  generatePatch: ReturnType<typeof vi.fn>;
  verifyPatch: ReturnType<typeof vi.fn>;
  calculatePrice: ReturnType<typeof vi.fn>;
};

// Re-mock proxyActivities to return our controlled activities
vi.mocked(proxyActivities).mockReturnValue(activities as never);

// Now import the workflow (uses our mocked activities)
const { fixWorkflow } = await import("./fix-workflow.js");

describe("fixWorkflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    activities.readSourceFile.mockResolvedValue({
      finding: {
        id: "f-001",
        scanId: "s-001",
        engine: "semgrep",
        ruleId: "xss",
        severity: "high",
        filePath: "src/app.ts",
        lineNumber: 10,
        title: "XSS",
        description: "XSS found",
        fixAvailable: true,
        estimatedLoc: 5,
      },
      sourceCode: "const x = 1;",
      filePath: "src/app.ts",
    });

    activities.generatePatch.mockResolvedValue({
      patch: "--- a/f.ts\n+++ b/f.ts\n-old\n+new",
      confidence: "high",
      description: "Fixed",
    });

    activities.verifyPatch.mockResolvedValue({
      passed: true,
      details: "Verified",
    });

    activities.calculatePrice.mockResolvedValue({
      locCount: 5,
      priceCents: 5,
      currency: "usd",
    });
  });

  it("completes successfully with all steps", async () => {
    const result = await fixWorkflow({
      fixId: "fix-001",
      findingId: "f-001",
      scanId: "s-001",
    });

    expect(result.fixId).toBe("fix-001");
    expect(result.status).toBe("completed");
    expect(result.patch).toContain("--- a/f.ts");
    expect(result.locCount).toBe(5);
    expect(result.priceCents).toBe(5);
  });

  it("passes finding data to readSourceFile", async () => {
    const findingData = {
      engine: "bandit",
      ruleId: "B101",
      severity: "low",
      filePath: "app.py",
      lineNumber: 5,
      title: "Assert",
      description: "Assert used",
      fixAvailable: false,
      estimatedLoc: 0,
    };

    await fixWorkflow({
      fixId: "fix-002",
      findingId: "f-002",
      scanId: "s-002",
      finding: findingData,
    });

    expect(activities.readSourceFile).toHaveBeenCalledWith(
      "f-002",
      "s-002",
      findingData,
    );
  });

  it("retries verification once on failure then completes", async () => {
    activities.verifyPatch
      .mockResolvedValueOnce({ passed: false, details: "First fail" })
      .mockResolvedValueOnce({ passed: true, details: "Second pass" });

    const result = await fixWorkflow({
      fixId: "fix-003",
      findingId: "f-003",
      scanId: "s-003",
    });

    expect(result.status).toBe("completed");
    expect(activities.verifyPatch).toHaveBeenCalledTimes(2);
  });

  it("returns failed when verification fails twice", async () => {
    activities.verifyPatch.mockResolvedValue({
      passed: false,
      details: "Still broken",
    });

    const result = await fixWorkflow({
      fixId: "fix-004",
      findingId: "f-004",
      scanId: "s-004",
    });

    expect(result.fixId).toBe("fix-004");
    expect(result.status).toBe("failed");
    expect(result.patch).toBeUndefined();
    expect(activities.verifyPatch).toHaveBeenCalledTimes(2);
  });

  it("returns failed when readSourceFile throws", async () => {
    activities.readSourceFile.mockRejectedValue(new Error("File not found"));

    const result = await fixWorkflow({
      fixId: "fix-005",
      findingId: "f-005",
      scanId: "s-005",
    });

    expect(result.status).toBe("failed");
  });

  it("returns failed when generatePatch throws", async () => {
    activities.generatePatch.mockRejectedValue(
      new Error("Patch generation error"),
    );

    const result = await fixWorkflow({
      fixId: "fix-006",
      findingId: "f-006",
      scanId: "s-006",
    });

    expect(result.status).toBe("failed");
  });

  it("returns failed when calculatePrice throws", async () => {
    activities.calculatePrice.mockRejectedValue(new Error("Price calc error"));

    const result = await fixWorkflow({
      fixId: "fix-007",
      findingId: "f-007",
      scanId: "s-007",
    });

    expect(result.status).toBe("failed");
  });

  it("sets up the progress query handler", async () => {
    await fixWorkflow({
      fixId: "fix-008",
      findingId: "f-008",
      scanId: "s-008",
    });

    expect(mockSetHandler).toHaveBeenCalledWith(
      "getFixProgress",
      expect.any(Function),
    );
  });
});
