import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@clawsec/worker", () => ({
  startScanWorkflow: vi.fn(),
  startFixWorkflow: vi.fn(),
}));

vi.mock("./connection.js", () => ({
  createRedisConnection: vi.fn(() => ({})),
}));

vi.mock("../services/pool-manager.js", () => ({
  getQueueDepth: vi.fn().mockResolvedValue(0),
}));

// Mock BullMQ Worker as a class to capture processor functions
const workerInstances: Array<{
  queue: string;
  processor: (job: unknown) => Promise<unknown>;
  close: ReturnType<typeof vi.fn>;
}> = [];

vi.mock("bullmq", () => {
  return {
    Worker: class MockWorker {
      queue: string;
      processor: (job: unknown) => Promise<unknown>;
      close: ReturnType<typeof vi.fn>;
      constructor(queue: string, processor: (job: unknown) => Promise<unknown>, _opts?: unknown) {
        this.queue = queue;
        this.processor = processor;
        this.close = vi.fn().mockResolvedValue(undefined);
        workerInstances.push(this);
      }
    },
  };
});

const { startScanWorkflow, startFixWorkflow } = await import(
  "@clawsec/worker"
);
const {
  createScanBridgeWorker,
  createFixBridgeWorker,
  startBridgeWorkers,
} = await import("./temporal-bridge.js");

describe("temporal-bridge", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    workerInstances.length = 0;
  });

  describe("createScanBridgeWorker", () => {
    it("creates a BullMQ worker for scan-jobs queue", () => {
      createScanBridgeWorker();
      expect(workerInstances).toHaveLength(1);
      expect(workerInstances[0]?.queue).toBe("scan-jobs");
    });

    it("calls startScanWorkflow with job data", async () => {
      vi.mocked(startScanWorkflow).mockResolvedValue("scan-wf-001");

      createScanBridgeWorker();
      const worker = workerInstances[0]!;
      const result = await worker.processor({
        data: { scanId: "s1", repoUrl: "https://github.com/test/repo" },
      });

      expect(startScanWorkflow).toHaveBeenCalledWith({
        scanId: "s1",
        repoUrl: "https://github.com/test/repo",
      });
      expect(result).toEqual({ workflowId: "scan-wf-001" });
    });
  });

  describe("createFixBridgeWorker", () => {
    it("creates a BullMQ worker for fix-jobs queue", () => {
      createFixBridgeWorker();
      expect(workerInstances).toHaveLength(1);
      expect(workerInstances[0]?.queue).toBe("fix-jobs");
    });

    it("calls startFixWorkflow with job data", async () => {
      vi.mocked(startFixWorkflow).mockResolvedValue("fix-wf-001");

      createFixBridgeWorker();
      const worker = workerInstances[0]!;
      const result = await worker.processor({
        data: { fixId: "f1", findingId: "fd1", scanId: "s1" },
      });

      expect(startFixWorkflow).toHaveBeenCalledWith({
        fixId: "f1",
        findingId: "fd1",
        scanId: "s1",
      });
      expect(result).toEqual({ workflowId: "fix-wf-001" });
    });
  });

  describe("createScanBridgeWorker (extended)", () => {
    it("propagates startScanWorkflow errors to the job processor", async () => {
      vi.mocked(startScanWorkflow).mockRejectedValue(
        new Error("Temporal unavailable"),
      );

      createScanBridgeWorker();
      const worker = workerInstances[0]!;

      await expect(
        worker.processor({
          data: { scanId: "s-fail", repoUrl: "https://github.com/test/repo" },
        }),
      ).rejects.toThrow("Temporal unavailable");
    });

    it("returns workflowId in result object", async () => {
      vi.mocked(startScanWorkflow).mockResolvedValue("wf-abc");

      createScanBridgeWorker();
      const worker = workerInstances[0]!;
      const result = await worker.processor({
        data: { scanId: "s2", repoUrl: "https://github.com/test/repo" },
      });

      expect(result).toEqual({ workflowId: "wf-abc" });
    });
  });

  describe("createFixBridgeWorker (extended)", () => {
    it("propagates startFixWorkflow errors to the job processor", async () => {
      vi.mocked(startFixWorkflow).mockRejectedValue(
        new Error("Workflow timeout"),
      );

      createFixBridgeWorker();
      const worker = workerInstances[0]!;

      await expect(
        worker.processor({
          data: { fixId: "f-fail", findingId: "fd-fail", scanId: "s-fail" },
        }),
      ).rejects.toThrow("Workflow timeout");
    });

    it("returns workflowId in result object", async () => {
      vi.mocked(startFixWorkflow).mockResolvedValue("wf-fix-123");

      createFixBridgeWorker();
      const worker = workerInstances[0]!;
      const result = await worker.processor({
        data: { fixId: "f2", findingId: "fd2", scanId: "s2" },
      });

      expect(result).toEqual({ workflowId: "wf-fix-123" });
    });
  });

  describe("startBridgeWorkers", () => {
    it("starts both scan and fix bridge workers", async () => {
      vi.mocked(startScanWorkflow).mockResolvedValue("wf-1");
      vi.mocked(startFixWorkflow).mockResolvedValue("wf-2");

      const cleanup = await startBridgeWorkers();
      expect(workerInstances).toHaveLength(2);

      const queues = workerInstances.map((w) => w.queue).sort();
      expect(queues).toEqual(["fix-jobs", "scan-jobs"]);

      // Cleanup should close both workers
      await cleanup();
      for (const w of workerInstances) {
        expect(w.close).toHaveBeenCalled();
      }
    });

    it("cleanup function can be called multiple times safely", async () => {
      vi.mocked(startScanWorkflow).mockResolvedValue("wf-1");
      vi.mocked(startFixWorkflow).mockResolvedValue("wf-2");

      const cleanup = await startBridgeWorkers();

      await cleanup();
      await cleanup(); // Second call should not throw

      for (const w of workerInstances) {
        expect(w.close).toHaveBeenCalledTimes(2);
      }
    });

    it("returns a function (cleanup)", async () => {
      vi.mocked(startScanWorkflow).mockResolvedValue("wf-1");
      vi.mocked(startFixWorkflow).mockResolvedValue("wf-2");

      const cleanup = await startBridgeWorkers();
      expect(typeof cleanup).toBe("function");
    });
  });
});
