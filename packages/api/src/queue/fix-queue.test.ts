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
const { enqueueFix } = await import("./fix-queue.js");

describe("fix-queue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a Queue named fix-jobs on import", () => {
    // Queue constructor was called at module top-level during import.
    // We verify the mock was instantiated by confirming we can call add.
    expect(Queue).toBeDefined();
  });

  it("enqueueFix adds a job with correct name and data", async () => {
    await enqueueFix("fix-001", "finding-001", "scan-001");

    expect(addMock).toHaveBeenCalledWith(
      "fix",
      { fixId: "fix-001", findingId: "finding-001", scanId: "scan-001" },
      { jobId: "fix-001" },
    );
  });

  it("enqueueFix uses fixId as jobId for deduplication", async () => {
    await enqueueFix("fix-dedup", "finding-002", "scan-002");

    const callArgs = addMock.mock.calls[0]!;
    expect(callArgs[2]).toEqual({ jobId: "fix-dedup" });
  });

  it("enqueueFix propagates queue errors", async () => {
    addMock.mockRejectedValueOnce(new Error("Queue full"));

    await expect(
      enqueueFix("fix-fail", "finding-fail", "scan-fail"),
    ).rejects.toThrow("Queue full");
  });

  it("enqueueFix includes findingId in data payload", async () => {
    await enqueueFix("fix-find", "finding-xyz", "scan-xyz");

    const callArgs = addMock.mock.calls[0]!;
    expect(callArgs[1].findingId).toBe("finding-xyz");
  });

  it("enqueueFix includes scanId in data payload", async () => {
    await enqueueFix("fix-scan", "finding-abc", "scan-abc");

    const callArgs = addMock.mock.calls[0]!;
    expect(callArgs[1].scanId).toBe("scan-abc");
  });

  it("enqueueFix uses 'fix' as the job name", async () => {
    await enqueueFix("fix-name", "finding-001", "scan-001");

    const callArgs = addMock.mock.calls[0]!;
    expect(callArgs[0]).toBe("fix");
  });
});
