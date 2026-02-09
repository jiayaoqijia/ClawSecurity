import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock drizzle-orm
vi.mock("drizzle-orm", () => ({
  eq: vi.fn((...args: unknown[]) => ["eq", ...args]),
  lt: vi.fn((...args: unknown[]) => ["lt", ...args]),
}));

// Mock db
const mockInsert = vi.fn();
const mockSelect = vi.fn();
const mockUpdate = vi.fn();

vi.mock("../db/index.js", () => ({
  db: {
    insert: (...args: unknown[]) => mockInsert(...args),
    select: (...args: unknown[]) => mockSelect(...args),
    update: (...args: unknown[]) => mockUpdate(...args),
  },
}));

vi.mock("../db/schema.js", () => ({
  workers: {
    id: "workers.id",
    name: "workers.name",
    status: "workers.status",
    lastHeartbeat: "workers.last_heartbeat",
    capacity: "workers.capacity",
    currentJobId: "workers.current_job_id",
  },
}));

describe("worker-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("registerWorker", () => {
    it("creates a worker and returns a record", async () => {
      const mockRow = {
        id: "w-001",
        name: "ant-1",
        status: "idle",
        lastHeartbeat: new Date("2026-01-15T10:00:00Z"),
        capacity: null,
        currentJobId: null,
      };

      mockInsert.mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([mockRow]),
        }),
      });

      const { registerWorker } = await import("./worker-service.js");
      const result = await registerWorker("ant-1");

      expect(result.id).toBe("w-001");
      expect(result.name).toBe("ant-1");
      expect(result.status).toBe("idle");
      expect(result.lastHeartbeat).toBe("2026-01-15T10:00:00.000Z");
      expect(result.capacity).toBeNull();
      expect(result.currentJobId).toBeNull();
    });

    it("passes capacity to values when provided", async () => {
      const mockRow = {
        id: "w-002",
        name: "ant-2",
        status: "idle",
        lastHeartbeat: new Date("2026-01-15T10:00:00Z"),
        capacity: { maxConcurrency: 4 },
        currentJobId: null,
      };

      const mockValues = vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([mockRow]),
      });
      mockInsert.mockReturnValue({ values: mockValues });

      const { registerWorker } = await import("./worker-service.js");
      const result = await registerWorker("ant-2", { maxConcurrency: 4 });

      expect(result.id).toBe("w-002");
      expect(result.capacity).toEqual({ maxConcurrency: 4 });
    });

    it("defaults capacity to null when not provided", async () => {
      const mockRow = {
        id: "w-003",
        name: "ant-3",
        status: "idle",
        lastHeartbeat: new Date("2026-01-15T10:00:00Z"),
        capacity: null,
        currentJobId: null,
      };

      const mockValues = vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([mockRow]),
      });
      mockInsert.mockReturnValue({ values: mockValues });

      const { registerWorker } = await import("./worker-service.js");
      const result = await registerWorker("ant-3");

      expect(mockValues).toHaveBeenCalledWith(
        expect.objectContaining({ capacity: null }),
      );
      expect(result.capacity).toBeNull();
    });
  });

  describe("heartbeat", () => {
    it("returns true when worker exists", async () => {
      mockUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([{ id: "w-001" }]),
          }),
        }),
      });

      const { heartbeat } = await import("./worker-service.js");
      const result = await heartbeat("w-001");

      expect(result).toBe(true);
    });

    it("returns false when worker not found", async () => {
      mockUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      const { heartbeat } = await import("./worker-service.js");
      const result = await heartbeat("nonexistent");

      expect(result).toBe(false);
    });

    it("includes currentJobId when provided", async () => {
      const mockSet = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([{ id: "w-001" }]),
        }),
      });
      mockUpdate.mockReturnValue({ set: mockSet });

      const { heartbeat } = await import("./worker-service.js");
      await heartbeat("w-001", "job-123");

      expect(mockSet).toHaveBeenCalledWith(
        expect.objectContaining({ currentJobId: "job-123" }),
      );
    });

    it("includes metrics when provided", async () => {
      const mockSet = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([{ id: "w-001" }]),
        }),
      });
      mockUpdate.mockReturnValue({ set: mockSet });

      const { heartbeat } = await import("./worker-service.js");
      await heartbeat("w-001", undefined, { cpu: 50 });

      expect(mockSet).toHaveBeenCalledWith(
        expect.objectContaining({ capacity: { cpu: 50 } }),
      );
    });
  });

  describe("listWorkers", () => {
    it("returns list of worker records", async () => {
      const rows = [
        {
          id: "w-001",
          name: "ant-1",
          status: "idle",
          lastHeartbeat: new Date("2026-01-15T10:00:00Z"),
          capacity: null,
          currentJobId: null,
        },
        {
          id: "w-002",
          name: "ant-2",
          status: "busy",
          lastHeartbeat: new Date("2026-01-15T10:01:00Z"),
          capacity: { maxConcurrency: 4 },
          currentJobId: "job-100",
        },
      ];

      mockSelect.mockReturnValue({
        from: vi.fn().mockResolvedValue(rows),
      });

      const { listWorkers } = await import("./worker-service.js");
      const result = await listWorkers();

      expect(result).toHaveLength(2);
      expect(result[0]!.id).toBe("w-001");
      expect(result[0]!.status).toBe("idle");
      expect(result[1]!.name).toBe("ant-2");
      expect(result[1]!.currentJobId).toBe("job-100");
    });

    it("returns empty array when no workers exist", async () => {
      mockSelect.mockReturnValue({
        from: vi.fn().mockResolvedValue([]),
      });

      const { listWorkers } = await import("./worker-service.js");
      const result = await listWorkers();

      expect(result).toEqual([]);
    });
  });

  describe("markStaleWorkers", () => {
    it("marks workers with old heartbeats as offline", async () => {
      mockUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([
              { id: "w-001" },
              { id: "w-002" },
            ]),
          }),
        }),
      });

      const { markStaleWorkers } = await import("./worker-service.js");
      const count = await markStaleWorkers();

      expect(count).toBe(2);
    });

    it("returns 0 when no workers are stale", async () => {
      mockUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      const { markStaleWorkers } = await import("./worker-service.js");
      const count = await markStaleWorkers();

      expect(count).toBe(0);
    });

    it("uses custom threshold when provided", async () => {
      const mockSet = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([]),
        }),
      });
      mockUpdate.mockReturnValue({ set: mockSet });

      const { markStaleWorkers } = await import("./worker-service.js");
      await markStaleWorkers(60_000);

      expect(mockSet).toHaveBeenCalledWith(
        expect.objectContaining({ status: "offline" }),
      );
    });

    it("converts lastHeartbeat to ISO string in toRecord", async () => {
      const row = {
        id: "w-001",
        name: "ant-1",
        status: "idle",
        lastHeartbeat: new Date("2026-02-01T12:00:00Z"),
        capacity: null,
        currentJobId: null,
      };

      mockSelect.mockReturnValue({
        from: vi.fn().mockResolvedValue([row]),
      });

      const { listWorkers } = await import("./worker-service.js");
      const result = await listWorkers();

      expect(result[0]!.lastHeartbeat).toBe("2026-02-01T12:00:00.000Z");
    });

    it("handles null lastHeartbeat in toRecord", async () => {
      const row = {
        id: "w-001",
        name: "ant-1",
        status: "idle",
        lastHeartbeat: null,
        capacity: null,
        currentJobId: null,
      };

      mockSelect.mockReturnValue({
        from: vi.fn().mockResolvedValue([row]),
      });

      const { listWorkers } = await import("./worker-service.js");
      const result = await listWorkers();

      expect(result[0]!.lastHeartbeat).toBeNull();
    });
  });

  describe("heartbeat with both optional params", () => {
    it("sets both currentJobId and capacity when both provided", async () => {
      const mockSet = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([{ id: "w-001" }]),
        }),
      });
      mockUpdate.mockReturnValue({ set: mockSet });

      const { heartbeat } = await import("./worker-service.js");
      await heartbeat("w-001", "job-999", { memory: 80 });

      expect(mockSet).toHaveBeenCalledWith(
        expect.objectContaining({
          currentJobId: "job-999",
          capacity: { memory: 80 },
        }),
      );
    });
  });
});
