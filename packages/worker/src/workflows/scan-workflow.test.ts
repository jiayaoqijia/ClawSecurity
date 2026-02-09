import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock @temporalio/workflow
const mockSetHandler = vi.fn();
const mockSleep = vi.fn().mockResolvedValue(undefined);
vi.mock("@temporalio/workflow", () => ({
  proxyActivities: vi.fn(() => ({
    cloneRepo: vi.fn(),
    runScan: vi.fn(),
    cleanupWorkDir: vi.fn(),
  })),
  defineQuery: vi.fn().mockReturnValue("getProgress"),
  setHandler: mockSetHandler,
  sleep: mockSleep,
}));

const { proxyActivities } = await import("@temporalio/workflow");
const activities = vi.mocked(proxyActivities)({} as never) as unknown as {
  cloneRepo: ReturnType<typeof vi.fn>;
  runScan: ReturnType<typeof vi.fn>;
  cleanupWorkDir: ReturnType<typeof vi.fn>;
};

vi.mocked(proxyActivities).mockReturnValue(activities as never);

const { scanWorkflow } = await import("./scan-workflow.js");

describe("scanWorkflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    activities.cloneRepo.mockResolvedValue(undefined);
    activities.runScan.mockResolvedValue({
      findings: [
        { id: "f1", ruleId: "xss", severity: "high" },
        { id: "f2", ruleId: "sqli", severity: "critical" },
      ],
    });
    activities.cleanupWorkDir.mockResolvedValue(undefined);
  });

  it("completes successfully with findings count", async () => {
    const result = await scanWorkflow({
      scanId: "scan-001",
      repoUrl: "https://github.com/test/repo.git",
    });

    expect(result.scanId).toBe("scan-001");
    expect(result.status).toBe("completed");
    expect(result.findingsCount).toBe(2);
    expect(result.duration).toBeGreaterThanOrEqual(0);
  });

  it("calls cloneRepo with correct arguments", async () => {
    await scanWorkflow({
      scanId: "scan-002",
      repoUrl: "https://github.com/test/other.git",
    });

    expect(activities.cloneRepo).toHaveBeenCalledWith(
      "https://github.com/test/other.git",
      "/tmp/clawsec-scan-scan-002",
    );
  });

  it("passes engines to runScan", async () => {
    await scanWorkflow({
      scanId: "scan-003",
      repoUrl: "https://github.com/test/repo.git",
      engines: ["semgrep", "trivy"],
    });

    expect(activities.runScan).toHaveBeenCalledWith(
      "/tmp/clawsec-scan-scan-003",
      ["semgrep", "trivy"],
    );
  });

  it("returns failed when cloneRepo throws", async () => {
    activities.cloneRepo.mockRejectedValue(new Error("Clone failed"));

    const result = await scanWorkflow({
      scanId: "scan-004",
      repoUrl: "https://github.com/bad/repo.git",
    });

    expect(result.status).toBe("failed");
    expect(result.findingsCount).toBe(0);
  });

  it("returns failed when runScan throws", async () => {
    activities.runScan.mockRejectedValue(new Error("Scanner crashed"));

    const result = await scanWorkflow({
      scanId: "scan-005",
      repoUrl: "https://github.com/test/repo.git",
    });

    expect(result.status).toBe("failed");
    expect(result.findingsCount).toBe(0);
  });

  it("calls cleanupWorkDir even on success", async () => {
    await scanWorkflow({
      scanId: "scan-006",
      repoUrl: "https://github.com/test/repo.git",
    });

    expect(activities.cleanupWorkDir).toHaveBeenCalledWith(
      "/tmp/clawsec-scan-scan-006",
    );
  });

  it("calls cleanupWorkDir even on failure", async () => {
    activities.runScan.mockRejectedValue(new Error("Fail"));

    await scanWorkflow({
      scanId: "scan-007",
      repoUrl: "https://github.com/test/repo.git",
    });

    expect(activities.cleanupWorkDir).toHaveBeenCalledWith(
      "/tmp/clawsec-scan-scan-007",
    );
  });

  it("does not fail if cleanup throws", async () => {
    activities.cleanupWorkDir.mockRejectedValue(new Error("Cleanup failed"));

    const result = await scanWorkflow({
      scanId: "scan-008",
      repoUrl: "https://github.com/test/repo.git",
    });

    expect(result.status).toBe("completed");
  });

  it("calls sleep after cleanup", async () => {
    await scanWorkflow({
      scanId: "scan-009",
      repoUrl: "https://github.com/test/repo.git",
    });

    expect(mockSleep).toHaveBeenCalledWith("1 second");
  });

  it("sets up the progress query handler", async () => {
    await scanWorkflow({
      scanId: "scan-010",
      repoUrl: "https://github.com/test/repo.git",
    });

    expect(mockSetHandler).toHaveBeenCalledWith(
      "getProgress",
      expect.any(Function),
    );
  });
});
