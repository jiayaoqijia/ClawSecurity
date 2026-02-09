import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock the worker service
vi.mock("../services/worker-service.js", () => ({
  registerWorker: vi.fn(),
  heartbeat: vi.fn(),
  listWorkers: vi.fn(),
}));

const { registerWorker, heartbeat, listWorkers } = await import(
  "../services/worker-service.js"
);
const { workers } = await import("./workers.js");

function buildApp() {
  const app = new Hono();
  app.route("/api/v1/workers", workers);
  return app;
}

describe("workers routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("POST /api/v1/workers", () => {
    it("registers a worker with name and capacity", async () => {
      vi.mocked(registerWorker).mockResolvedValue({
        id: "w-001",
        name: "inquisitor-01",
        status: "idle",
        lastHeartbeat: "2026-02-09T00:00:00.000Z",
        capacity: { maxConcurrency: 4 },
        currentJobId: null,
      });

      const res = await app.request("/api/v1/workers", {
        method: "POST",
        body: JSON.stringify({ name: "inquisitor-01", capacity: { maxConcurrency: 4 } }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.id).toBe("w-001");
      expect(body.name).toBe("inquisitor-01");
      expect(body.status).toBe("idle");
      expect(vi.mocked(registerWorker)).toHaveBeenCalledWith(
        "inquisitor-01",
        { maxConcurrency: 4 },
      );
    });

    it("registers a worker with name only", async () => {
      vi.mocked(registerWorker).mockResolvedValue({
        id: "w-002",
        name: "surgeon-01",
        status: "idle",
        lastHeartbeat: "2026-02-09T00:00:00.000Z",
        capacity: null,
        currentJobId: null,
      });

      const res = await app.request("/api/v1/workers", {
        method: "POST",
        body: JSON.stringify({ name: "surgeon-01" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.name).toBe("surgeon-01");
      expect(vi.mocked(registerWorker)).toHaveBeenCalledWith("surgeon-01", undefined);
    });

    it("rejects missing name with 400", async () => {
      const res = await app.request("/api/v1/workers", {
        method: "POST",
        body: JSON.stringify({}),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("name is required and must be a string");
    });

    it("rejects non-string name with 400", async () => {
      const res = await app.request("/api/v1/workers", {
        method: "POST",
        body: JSON.stringify({ name: 42 }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("name is required and must be a string");
    });

    it("rejects non-object capacity with 400", async () => {
      const res = await app.request("/api/v1/workers", {
        method: "POST",
        body: JSON.stringify({ name: "test-worker", capacity: "invalid" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("capacity must be an object");
    });
  });

  describe("POST /api/v1/workers/:id/heartbeat", () => {
    it("sends heartbeat with currentJobId and metrics", async () => {
      vi.mocked(heartbeat).mockResolvedValue(true);

      const res = await app.request("/api/v1/workers/w-001/heartbeat", {
        method: "POST",
        body: JSON.stringify({
          currentJobId: "job-123",
          metrics: { cpu: 45, mem: 128 },
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(vi.mocked(heartbeat)).toHaveBeenCalledWith(
        "w-001",
        "job-123",
        { cpu: 45, mem: 128 },
      );
    });

    it("sends heartbeat with empty body", async () => {
      vi.mocked(heartbeat).mockResolvedValue(true);

      const res = await app.request("/api/v1/workers/w-001/heartbeat", {
        method: "POST",
        body: JSON.stringify({}),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
      expect(vi.mocked(heartbeat)).toHaveBeenCalledWith(
        "w-001",
        undefined,
        undefined,
      );
    });

    it("returns 404 for non-existent worker", async () => {
      vi.mocked(heartbeat).mockResolvedValue(false);

      const res = await app.request("/api/v1/workers/nonexistent/heartbeat", {
        method: "POST",
        body: JSON.stringify({}),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toBe("Worker not found");
    });

    it("rejects non-string currentJobId with 400", async () => {
      const res = await app.request("/api/v1/workers/w-001/heartbeat", {
        method: "POST",
        body: JSON.stringify({ currentJobId: 123 }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("currentJobId must be a string");
    });

    it("rejects non-object metrics with 400", async () => {
      const res = await app.request("/api/v1/workers/w-001/heartbeat", {
        method: "POST",
        body: JSON.stringify({ metrics: "bad" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("metrics must be an object");
    });
  });

  describe("GET /api/v1/workers", () => {
    it("returns list of all workers", async () => {
      const mockWorkers = [
        {
          id: "w-001",
          name: "inquisitor-01",
          status: "scanning",
          lastHeartbeat: "2026-02-09T00:00:00.000Z",
          capacity: { maxConcurrency: 4 },
          currentJobId: "job-123",
        },
        {
          id: "w-002",
          name: "surgeon-01",
          status: "idle",
          lastHeartbeat: "2026-02-09T00:00:00.000Z",
          capacity: null,
          currentJobId: null,
        },
      ];
      vi.mocked(listWorkers).mockResolvedValue(mockWorkers);

      const res = await app.request("/api/v1/workers");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(2);
      expect(body[0].name).toBe("inquisitor-01");
      expect(body[1].name).toBe("surgeon-01");
      expect(vi.mocked(listWorkers)).toHaveBeenCalledOnce();
    });

    it("returns empty array when no workers registered", async () => {
      vi.mocked(listWorkers).mockResolvedValue([]);

      const res = await app.request("/api/v1/workers");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual([]);
    });
  });
});
