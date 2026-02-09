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
  defineQuery: vi.fn().mockReturnValue("getScheduledScanProgress"),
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

const { scheduledScanWorkflow } = await import("./scheduled-scan-workflow.js");

describe("scheduledScanWorkflow", () => {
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
    const result = await scheduledScanWorkflow({
      scheduleId: "sched-001",
      repoUrl: "https://github.com/test/repo.git",
      engines: ["semgrep", "trivy"],
    });

    expect(result.scheduleId).toBe("sched-001");
    expect(result.status).toBe("completed");
    expect(result.findingsCount).toBe(2);
    expect(result.duration).toBeGreaterThanOrEqual(0);
  });

  it("calls cloneRepo with correct arguments", async () => {
    await scheduledScanWorkflow({
      scheduleId: "sched-002",
      repoUrl: "https://github.com/test/other.git",
      engines: ["semgrep"],
    });

    expect(activities.cloneRepo).toHaveBeenCalledWith(
      "https://github.com/test/other.git",
      expect.stringContaining("/tmp/clawsec-scheduled-sched-002-"),
    );
  });

  it("passes engines to runScan", async () => {
    await scheduledScanWorkflow({
      scheduleId: "sched-003",
      repoUrl: "https://github.com/test/repo.git",
      engines: ["semgrep", "trivy"],
    });

    expect(activities.runScan).toHaveBeenCalledWith(
      expect.stringContaining("/tmp/clawsec-scheduled-sched-003-"),
      ["semgrep", "trivy"],
    );
  });

  it("returns failed when cloneRepo throws", async () => {
    activities.cloneRepo.mockRejectedValue(new Error("Clone failed"));

    const result = await scheduledScanWorkflow({
      scheduleId: "sched-004",
      repoUrl: "https://github.com/bad/repo.git",
      engines: ["semgrep"],
    });

    expect(result.status).toBe("failed");
    expect(result.findingsCount).toBe(0);
  });

  it("returns failed when runScan throws", async () => {
    activities.runScan.mockRejectedValue(new Error("Scanner crashed"));

    const result = await scheduledScanWorkflow({
      scheduleId: "sched-005",
      repoUrl: "https://github.com/test/repo.git",
      engines: ["semgrep"],
    });

    expect(result.status).toBe("failed");
    expect(result.findingsCount).toBe(0);
  });

  it("calls cleanupWorkDir even on success", async () => {
    await scheduledScanWorkflow({
      scheduleId: "sched-006",
      repoUrl: "https://github.com/test/repo.git",
      engines: ["semgrep"],
    });

    expect(activities.cleanupWorkDir).toHaveBeenCalledWith(
      expect.stringContaining("/tmp/clawsec-scheduled-sched-006-"),
    );
  });

  it("calls cleanupWorkDir even on failure", async () => {
    activities.runScan.mockRejectedValue(new Error("Fail"));

    await scheduledScanWorkflow({
      scheduleId: "sched-007",
      repoUrl: "https://github.com/test/repo.git",
      engines: ["semgrep"],
    });

    expect(activities.cleanupWorkDir).toHaveBeenCalledWith(
      expect.stringContaining("/tmp/clawsec-scheduled-sched-007-"),
    );
  });

  it("does not fail if cleanup throws", async () => {
    activities.cleanupWorkDir.mockRejectedValue(new Error("Cleanup failed"));

    const result = await scheduledScanWorkflow({
      scheduleId: "sched-008",
      repoUrl: "https://github.com/test/repo.git",
      engines: ["semgrep"],
    });

    expect(result.status).toBe("completed");
  });

  it("calls sleep after cleanup", async () => {
    await scheduledScanWorkflow({
      scheduleId: "sched-009",
      repoUrl: "https://github.com/test/repo.git",
      engines: ["semgrep"],
    });

    expect(mockSleep).toHaveBeenCalledWith("1 second");
  });

  it("sets up the progress query handler", async () => {
    await scheduledScanWorkflow({
      scheduleId: "sched-010",
      repoUrl: "https://github.com/test/repo.git",
      engines: ["semgrep"],
    });

    expect(mockSetHandler).toHaveBeenCalledWith(
      "getScheduledScanProgress",
      expect.any(Function),
    );
  });

  it("returns completed with zero findings when scan finds nothing", async () => {
    activities.runScan.mockResolvedValue({ findings: [] });

    const result = await scheduledScanWorkflow({
      scheduleId: "sched-011",
      repoUrl: "https://github.com/test/clean-repo.git",
      engines: ["semgrep", "trivy"],
    });

    expect(result.status).toBe("completed");
    expect(result.findingsCount).toBe(0);
    expect(result.scheduleId).toBe("sched-011");
  });

  it("includes positive duration even on fast completion", async () => {
    activities.runScan.mockResolvedValue({ findings: [] });

    const result = await scheduledScanWorkflow({
      scheduleId: "sched-012",
      repoUrl: "https://github.com/test/repo.git",
      engines: ["semgrep"],
    });

    expect(result.duration).toBeGreaterThanOrEqual(0);
    expect(typeof result.duration).toBe("number");
  });

  it("still cleans up when runScan returns many findings", async () => {
    const manyFindings = Array.from({ length: 100 }, (_, i) => ({
      id: `f${i}`,
      ruleId: `rule-${i}`,
      severity: "medium",
    }));
    activities.runScan.mockResolvedValue({ findings: manyFindings });

    const result = await scheduledScanWorkflow({
      scheduleId: "sched-013",
      repoUrl: "https://github.com/test/repo.git",
      engines: ["semgrep"],
    });

    expect(result.status).toBe("completed");
    expect(result.findingsCount).toBe(100);
    expect(activities.cleanupWorkDir).toHaveBeenCalled();
  });

  it("calls sleep even when cleanup fails", async () => {
    activities.cleanupWorkDir.mockRejectedValue(new Error("disk full"));

    await scheduledScanWorkflow({
      scheduleId: "sched-014",
      repoUrl: "https://github.com/test/repo.git",
      engines: ["semgrep"],
    });

    expect(mockSleep).toHaveBeenCalledWith("1 second");
  });

  it("returns failed status with zero findings on clone error", async () => {
    activities.cloneRepo.mockRejectedValue(new Error("auth failure"));

    const result = await scheduledScanWorkflow({
      scheduleId: "sched-015",
      repoUrl: "https://github.com/private/repo.git",
      engines: ["semgrep"],
    });

    expect(result.status).toBe("failed");
    expect(result.findingsCount).toBe(0);
    expect(result.scheduleId).toBe("sched-015");
    // cleanup should still be called
    expect(activities.cleanupWorkDir).toHaveBeenCalled();
  });

  it("uses all provided engines", async () => {
    await scheduledScanWorkflow({
      scheduleId: "sched-016",
      repoUrl: "https://github.com/test/repo.git",
      engines: ["semgrep", "trivy", "osv-scanner"],
    });

    expect(activities.runScan).toHaveBeenCalledWith(
      expect.any(String),
      ["semgrep", "trivy", "osv-scanner"],
    );
  });
});
