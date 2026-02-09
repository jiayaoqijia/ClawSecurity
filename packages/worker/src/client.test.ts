import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the @temporalio/client module
const mockStart = vi.fn();
const mockGetHandle = vi.fn();
const mockConnect = vi.fn();

vi.mock("@temporalio/client", () => {
  const MockClient = function () {
    return {
      workflow: {
        start: mockStart,
        getHandle: mockGetHandle,
      },
    };
  };
  return {
    Connection: {
      connect: (...args: unknown[]) => mockConnect(...args),
    },
    Client: MockClient,
  };
});

// Dynamic import after mocking
const {
  startScanWorkflow,
  startFixWorkflow,
  getScanWorkflowStatus,
  getFixWorkflowStatus,
} = await import("./client.js");

describe("client - startScanWorkflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConnect.mockResolvedValue({ close: vi.fn() });
    mockStart.mockResolvedValue({ workflowId: "scan-abc123" });
  });

  it("starts a scan workflow with correct parameters", async () => {
    const input = {
      scanId: "abc123",
      repoUrl: "https://github.com/test/repo",
    };

    const workflowId = await startScanWorkflow(input);

    expect(workflowId).toBe("scan-abc123");
    expect(mockStart).toHaveBeenCalledWith("scanWorkflow", {
      args: [input],
      taskQueue: "clawsec-tasks",
      workflowId: "scan-abc123",
      workflowExecutionTimeout: "30 minutes",
    });
  });

  it("generates workflowId from scanId", async () => {
    const input = {
      scanId: "my-scan-id",
      repoUrl: "https://github.com/test/repo",
    };

    await startScanWorkflow(input);

    expect(mockStart).toHaveBeenCalledWith(
      "scanWorkflow",
      expect.objectContaining({ workflowId: "scan-my-scan-id" }),
    );
  });

  it("passes optional engines in the input", async () => {
    const input = {
      scanId: "s1",
      repoUrl: "https://github.com/test/repo",
      engines: ["semgrep", "trivy"],
    };

    await startScanWorkflow(input);

    const callArgs = mockStart.mock.calls[0]!;
    expect(callArgs[1].args[0].engines).toEqual(["semgrep", "trivy"]);
  });

  it("propagates Temporal SDK errors", async () => {
    mockStart.mockRejectedValue(new Error("Temporal unavailable"));

    await expect(
      startScanWorkflow({ scanId: "fail", repoUrl: "https://github.com/x" }),
    ).rejects.toThrow("Temporal unavailable");
  });
});

describe("client - startFixWorkflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConnect.mockResolvedValue({ close: vi.fn() });
    mockStart.mockResolvedValue({ workflowId: "fix-xyz789" });
  });

  it("starts a fix workflow with correct parameters", async () => {
    const input = {
      fixId: "xyz789",
      findingId: "finding-001",
      scanId: "scan-001",
    };

    const workflowId = await startFixWorkflow(input);

    expect(workflowId).toBe("fix-xyz789");
    expect(mockStart).toHaveBeenCalledWith("fixWorkflow", {
      args: [input],
      taskQueue: "clawsec-tasks",
      workflowId: "fix-xyz789",
      workflowExecutionTimeout: "15 minutes",
    });
  });

  it("generates workflowId from fixId", async () => {
    const input = {
      fixId: "my-fix",
      findingId: "f1",
      scanId: "s1",
    };

    await startFixWorkflow(input);

    expect(mockStart).toHaveBeenCalledWith(
      "fixWorkflow",
      expect.objectContaining({ workflowId: "fix-my-fix" }),
    );
  });

  it("includes optional finding data in the input", async () => {
    const input = {
      fixId: "f1",
      findingId: "finding-001",
      scanId: "scan-001",
      finding: {
        engine: "semgrep",
        ruleId: "xss-001",
        severity: "high",
        filePath: "src/app.ts",
        lineNumber: 42,
        title: "XSS vulnerability",
        description: "Unsanitized input",
        fixAvailable: true,
        estimatedLoc: 15,
      },
    };

    await startFixWorkflow(input);

    const callArgs = mockStart.mock.calls[0]!;
    expect(callArgs[1].args[0].finding).toBeDefined();
    expect(callArgs[1].args[0].finding.engine).toBe("semgrep");
  });

  it("propagates workflow start errors", async () => {
    mockStart.mockRejectedValue(new Error("workflow already running"));

    await expect(
      startFixWorkflow({ fixId: "dup", findingId: "f1", scanId: "s1" }),
    ).rejects.toThrow("workflow already running");
  });
});

describe("client - getScanWorkflowStatus", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConnect.mockResolvedValue({ close: vi.fn() });
  });

  it("returns status for a running workflow", async () => {
    mockGetHandle.mockReturnValue({
      describe: vi.fn().mockResolvedValue({
        status: { name: "RUNNING" },
      }),
      result: vi.fn(),
    });

    const result = await getScanWorkflowStatus("scan-abc");

    expect(result.status).toBe("RUNNING");
    expect(result.result).toBeUndefined();
    expect(mockGetHandle).toHaveBeenCalledWith("scan-abc");
  });

  it("returns status and result for a completed workflow", async () => {
    const scanResult = {
      scanId: "abc",
      findingsCount: 5,
      status: "completed",
      duration: 12345,
    };

    mockGetHandle.mockReturnValue({
      describe: vi.fn().mockResolvedValue({
        status: { name: "COMPLETED" },
      }),
      result: vi.fn().mockResolvedValue(scanResult),
    });

    const result = await getScanWorkflowStatus("scan-abc");

    expect(result.status).toBe("COMPLETED");
    expect(result.result).toEqual(scanResult);
  });

  it("returns only status for non-completed workflows", async () => {
    mockGetHandle.mockReturnValue({
      describe: vi.fn().mockResolvedValue({
        status: { name: "FAILED" },
      }),
      result: vi.fn(),
    });

    const result = await getScanWorkflowStatus("scan-fail");

    expect(result.status).toBe("FAILED");
    expect(result.result).toBeUndefined();
  });
});

describe("client - getFixWorkflowStatus", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConnect.mockResolvedValue({ close: vi.fn() });
  });

  it("returns status for a running fix workflow", async () => {
    mockGetHandle.mockReturnValue({
      describe: vi.fn().mockResolvedValue({
        status: { name: "RUNNING" },
      }),
      result: vi.fn(),
    });

    const result = await getFixWorkflowStatus("fix-xyz");

    expect(result.status).toBe("RUNNING");
    expect(result.result).toBeUndefined();
  });

  it("returns result for a completed fix workflow", async () => {
    const fixResult = {
      fixId: "xyz",
      status: "completed",
      patch: "--- a/file.ts\n+++ b/file.ts",
      locCount: 10,
      priceCents: 10,
    };

    mockGetHandle.mockReturnValue({
      describe: vi.fn().mockResolvedValue({
        status: { name: "COMPLETED" },
      }),
      result: vi.fn().mockResolvedValue(fixResult),
    });

    const result = await getFixWorkflowStatus("fix-xyz");

    expect(result.status).toBe("COMPLETED");
    expect(result.result).toEqual(fixResult);
    expect(result.result?.patch).toContain("---");
  });

  it("does not return result for timed-out workflow", async () => {
    mockGetHandle.mockReturnValue({
      describe: vi.fn().mockResolvedValue({
        status: { name: "TIMED_OUT" },
      }),
      result: vi.fn(),
    });

    const result = await getFixWorkflowStatus("fix-timeout");

    expect(result.status).toBe("TIMED_OUT");
    expect(result.result).toBeUndefined();
  });
});
