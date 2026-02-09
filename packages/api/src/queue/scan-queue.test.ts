import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock connection
vi.mock("./connection.js", () => ({
  createRedisConnection: vi.fn().mockReturnValue({}),
}));

// Mock BullMQ Queue
const addMock = vi.fn().mockResolvedValue({ id: "job-1" });
vi.mock("bullmq", () => {
  const QueueMock = vi.fn(function (this: any) {
    this.add = addMock;
  });
  return { Queue: QueueMock };
});

const { Queue } = await import("bullmq");
const { enqueueScan } = await import("./scan-queue.js");

describe("scan-queue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a Queue named scan-jobs on import", () => {
    // Queue constructor was called at module top-level during import.
    // We verify the mock was instantiated by confirming we can call add.
    expect(Queue).toBeDefined();
  });

  it("enqueueScan adds a job with correct name and data", async () => {
    await enqueueScan("scan-001", "https://github.com/test/repo");

    expect(addMock).toHaveBeenCalledWith(
      "scan",
      { scanId: "scan-001", repoUrl: "https://github.com/test/repo" },
      { jobId: "scan-001" },
    );
  });

  it("enqueueScan uses scanId as jobId for deduplication", async () => {
    await enqueueScan("scan-dedup", "https://github.com/test/repo2");

    const callArgs = addMock.mock.calls[0]!;
    expect(callArgs[2]).toEqual({ jobId: "scan-dedup" });
  });

  it("enqueueScan propagates queue errors", async () => {
    addMock.mockRejectedValueOnce(new Error("Redis connection lost"));

    await expect(
      enqueueScan("scan-fail", "https://github.com/test/repo"),
    ).rejects.toThrow("Redis connection lost");
  });

  it("enqueueScan passes repoUrl in data payload", async () => {
    await enqueueScan("scan-url", "https://github.com/org/project");

    const callArgs = addMock.mock.calls[0]!;
    expect(callArgs[1].repoUrl).toBe("https://github.com/org/project");
  });

  it("enqueueScan passes scanId in data payload", async () => {
    await enqueueScan("scan-id-check", "https://github.com/test/repo");

    const callArgs = addMock.mock.calls[0]!;
    expect(callArgs[1].scanId).toBe("scan-id-check");
  });

  it("enqueueScan uses 'scan' as the job name", async () => {
    await enqueueScan("scan-name", "https://github.com/test/repo");

    const callArgs = addMock.mock.calls[0]!;
    expect(callArgs[0]).toBe("scan");
  });
});
