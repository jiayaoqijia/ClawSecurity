import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock the pool manager service
vi.mock("../services/pool-manager.js", () => ({
  getPoolStatus: vi.fn(),
}));

const { getPoolStatus } = await import("../services/pool-manager.js");
const { pool } = await import("./pool.js");

function buildApp() {
  const app = new Hono();
  app.route("/api/v1/pool", pool);
  return app;
}

describe("pool routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/v1/pool", () => {
    it("returns pool status", async () => {
      vi.mocked(getPoolStatus).mockResolvedValue({
        activeWorkers: 3,
        totalWorkers: 5,
        queueDepth: 7,
        avgScanTimeMs: 45000,
        utilization: 0.6,
      });

      const res = await app.request("/api/v1/pool");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.activeWorkers).toBe(3);
      expect(body.totalWorkers).toBe(5);
      expect(body.queueDepth).toBe(7);
      expect(body.avgScanTimeMs).toBe(45000);
      expect(body.utilization).toBe(0.6);
      expect(vi.mocked(getPoolStatus)).toHaveBeenCalledOnce();
    });

    it("returns zero values when pool is empty", async () => {
      vi.mocked(getPoolStatus).mockResolvedValue({
        activeWorkers: 0,
        totalWorkers: 0,
        queueDepth: 0,
        avgScanTimeMs: 0,
        utilization: 0,
      });

      const res = await app.request("/api/v1/pool");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.activeWorkers).toBe(0);
      expect(body.totalWorkers).toBe(0);
      expect(body.queueDepth).toBe(0);
      expect(body.utilization).toBe(0);
    });

    it("returns 500 when service throws", async () => {
      vi.mocked(getPoolStatus).mockRejectedValue(new Error("DB down"));

      const app = new Hono();
      app.onError((err, c) => {
        return c.json({ error: err.message }, 500);
      });
      app.route("/api/v1/pool", pool);

      const res = await app.request("/api/v1/pool");

      expect(res.status).toBe(500);
      const body = await res.json();
      expect(body.error).toBe("DB down");
    });
  });
});
