import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock drizzle-orm
vi.mock("drizzle-orm", () => ({
  eq: vi.fn((...args: unknown[]) => args),
  sql: vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => ({
    strings,
    values,
  })),
  lt: vi.fn((...args: unknown[]) => args),
}));

// Mock DB
vi.mock("../db/index.js", () => ({
  db: {
    select: vi.fn(),
    update: vi.fn(),
  },
}));

// Mock schema
vi.mock("../db/schema.js", () => ({
  workers: {
    id: "workers.id",
    name: "workers.name",
    status: "workers.status",
    lastHeartbeat: "workers.lastHeartbeat",
    capacity: "workers.capacity",
    currentJobId: "workers.currentJobId",
  },
  scans: {
    id: "scans.id",
    status: "scans.status",
    createdAt: "scans.createdAt",
    updatedAt: "scans.updatedAt",
  },
}));

// Mock queue connection
vi.mock("../queue/connection.js", () => ({
  createRedisConnection: vi.fn(() => ({
    disconnect: vi.fn(),
  })),
}));

// Mock BullMQ Queue
const mockGetJobCounts = vi.fn();
const mockClose = vi.fn().mockResolvedValue(undefined);

vi.mock("bullmq", () => ({
  Queue: class MockQueue {
    getJobCounts = mockGetJobCounts;
    close = mockClose;
  },
}));

const { db } = await import("../db/index.js");
const {
  getPoolStatus,
  getWorkerCapacity,
  canAcceptJob,
  markStaleWorkers,
  getQueueDepth,
} = await import("./pool-manager.js");

describe("pool-manager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getPoolStatus", () => {
    it("returns pool status with active/total workers, queue depth, avg scan time, and utilization", async () => {
      // Mock worker counts query
      const workerChain = {
        from: vi.fn().mockResolvedValue([{ total: 5, active: 3 }]),
      };
      // Mock avg scan time query
      const scanChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([{ avgMs: 45000 }]),
      };

      vi.mocked(db.select)
        .mockReturnValueOnce(workerChain as never) // worker counts
        .mockReturnValueOnce(scanChain as never); // avg scan time

      mockGetJobCounts.mockResolvedValue({ waiting: 2, delayed: 1 });

      const status = await getPoolStatus();

      expect(status.totalWorkers).toBe(5);
      expect(status.activeWorkers).toBe(3);
      expect(status.avgScanTimeMs).toBe(45000);
      expect(status.utilization).toBeCloseTo(0.6);
      expect(status.queueDepth).toBeGreaterThanOrEqual(0);
    });

    it("returns zero utilization when no workers exist", async () => {
      const workerChain = {
        from: vi.fn().mockResolvedValue([{ total: 0, active: 0 }]),
      };
      const scanChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([{ avgMs: 0 }]),
      };

      vi.mocked(db.select)
        .mockReturnValueOnce(workerChain as never)
        .mockReturnValueOnce(scanChain as never);

      mockGetJobCounts.mockResolvedValue({ waiting: 0, delayed: 0 });

      const status = await getPoolStatus();

      expect(status.totalWorkers).toBe(0);
      expect(status.activeWorkers).toBe(0);
      expect(status.utilization).toBe(0);
    });

    it("handles null rows gracefully", async () => {
      const workerChain = {
        from: vi.fn().mockResolvedValue([undefined]),
      };
      const scanChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([undefined]),
      };

      vi.mocked(db.select)
        .mockReturnValueOnce(workerChain as never)
        .mockReturnValueOnce(scanChain as never);

      mockGetJobCounts.mockResolvedValue({ waiting: 0, delayed: 0 });

      const status = await getPoolStatus();

      expect(status.totalWorkers).toBe(0);
      expect(status.activeWorkers).toBe(0);
      expect(status.avgScanTimeMs).toBe(0);
      expect(status.utilization).toBe(0);
    });
  });

  describe("getWorkerCapacity", () => {
    it("returns capacity from the workers table", async () => {
      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([
          { capacity: { maxConcurrentJobs: 3, currentJobs: 1 } },
        ]),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      const cap = await getWorkerCapacity("worker-1");

      expect(cap.maxConcurrentJobs).toBe(3);
      expect(cap.currentJobs).toBe(1);
    });

    it("returns empty object when capacity is null", async () => {
      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([{ capacity: null }]),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      const cap = await getWorkerCapacity("worker-2");

      expect(cap).toEqual({});
    });

    it("returns empty object when worker not found", async () => {
      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([undefined]),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      const cap = await getWorkerCapacity("nonexistent");

      expect(cap).toEqual({});
    });
  });

  describe("canAcceptJob", () => {
    it("returns true when currentJobs < maxConcurrentJobs", async () => {
      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([
          { capacity: { maxConcurrentJobs: 3, currentJobs: 1 } },
        ]),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      const result = await canAcceptJob("worker-1");

      expect(result).toBe(true);
    });

    it("returns false when currentJobs >= maxConcurrentJobs", async () => {
      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([
          { capacity: { maxConcurrentJobs: 2, currentJobs: 2 } },
        ]),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      const result = await canAcceptJob("worker-1");

      expect(result).toBe(false);
    });

    it("defaults to maxConcurrentJobs=1 when capacity is empty", async () => {
      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([{ capacity: null }]),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      // With no capacity info: maxJobs=1, currentJobs=0 -> can accept
      const result = await canAcceptJob("worker-1");

      expect(result).toBe(true);
    });
  });

  describe("markStaleWorkers", () => {
    it("updates stale workers to offline status", async () => {
      const chain = {
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([
          { id: "w1" },
          { id: "w2" },
        ]),
      };
      vi.mocked(db.update).mockReturnValue(chain as never);

      const count = await markStaleWorkers();

      expect(count).toBe(2);
    });

    it("returns 0 when no stale workers", async () => {
      const chain = {
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([]),
      };
      vi.mocked(db.update).mockReturnValue(chain as never);

      const count = await markStaleWorkers();

      expect(count).toBe(0);
    });

    it("accepts custom threshold", async () => {
      const chain = {
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([{ id: "w3" }]),
      };
      vi.mocked(db.update).mockReturnValue(chain as never);

      const count = await markStaleWorkers(30000);

      expect(count).toBe(1);
    });
  });

  describe("getQueueDepth", () => {
    it("sums waiting and delayed jobs across both queues", async () => {
      mockGetJobCounts
        .mockResolvedValueOnce({ waiting: 3, delayed: 2 }) // scan queue
        .mockResolvedValueOnce({ waiting: 1, delayed: 0 }); // fix queue

      const depth = await getQueueDepth();

      expect(depth).toBe(6);
    });

    it("returns 0 when queues are empty", async () => {
      mockGetJobCounts.mockResolvedValue({ waiting: 0, delayed: 0 });

      const depth = await getQueueDepth();

      expect(depth).toBe(0);
    });
  });
});
