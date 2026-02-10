import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

vi.mock("../services/alert-service.js", () => ({
  getAlerts: vi.fn(),
  getAlert: vi.fn(),
  getAlertStats: vi.fn(),
  updateAlertStatus: vi.fn(),
  deleteAlert: vi.fn(),
}));

const {
  getAlerts,
  getAlert,
  getAlertStats,
  updateAlertStatus,
  deleteAlert,
} = await import("../services/alert-service.js");
const { alertRoutes } = await import("./alerts.js");

function buildApp() {
  const app = new Hono();
  app.use("*", async (c, next) => {
    const userId = c.req.header("x-user-id");
    if (userId) {
      c.set("user", { id: userId, email: "test@example.com", name: "Test", role: "user", createdAt: "" });
    } else {
      c.set("user", null);
    }
    return next();
  });
  app.route("/api/v1/alerts", alertRoutes);
  return app;
}

const mockAlert = {
  id: "alert-001",
  userId: "user-001",
  type: "sensitive_data_leak" as const,
  severity: "high" as const,
  status: "open" as const,
  title: "Test alert",
  description: "Test description",
  source: "dynamic_scan" as const,
  metadata: {},
  findingId: null,
  acknowledgedAt: null,
  resolvedAt: null,
  createdAt: "2026-01-15T00:00:00.000Z",
  updatedAt: "2026-01-15T00:00:00.000Z",
};

describe("alert routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/v1/alerts", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/alerts");
      expect(res.status).toBe(401);
    });

    it("returns alerts list", async () => {
      vi.mocked(getAlerts).mockResolvedValue({
        alerts: [mockAlert],
        total: 1,
      });

      const res = await app.request("/api/v1/alerts", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.alerts).toHaveLength(1);
      expect(body.total).toBe(1);
    });

    it("passes query params as filters", async () => {
      vi.mocked(getAlerts).mockResolvedValue({ alerts: [], total: 0 });

      await app.request("/api/v1/alerts?severity=high&status=open&limit=10&offset=5", {
        headers: { "x-user-id": "user-001" },
      });

      expect(getAlerts).toHaveBeenCalledWith("user-001", {
        severity: "high",
        status: "open",
        type: undefined,
        source: undefined,
        limit: 10,
        offset: 5,
      });
    });
  });

  describe("GET /api/v1/alerts/stats", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/alerts/stats");
      expect(res.status).toBe(401);
    });

    it("returns alert stats", async () => {
      vi.mocked(getAlertStats).mockResolvedValue({
        total: 5,
        byStatus: { open: 3, acknowledged: 1, resolved: 1, dismissed: 0 },
        bySeverity: { critical: 1, high: 2, medium: 1, low: 1, info: 0 },
        byType: { sensitive_data_leak: 3, suspicious_command: 2 },
      });

      const res = await app.request("/api/v1/alerts/stats", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.total).toBe(5);
      expect(body.byStatus.open).toBe(3);
    });
  });

  describe("GET /api/v1/alerts/:id", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/alerts/alert-001");
      expect(res.status).toBe(401);
    });

    it("returns a single alert", async () => {
      vi.mocked(getAlert).mockResolvedValue(mockAlert);

      const res = await app.request("/api/v1/alerts/alert-001", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.id).toBe("alert-001");
    });

    it("returns 404 when alert not found", async () => {
      vi.mocked(getAlert).mockResolvedValue(null);

      const res = await app.request("/api/v1/alerts/nonexistent", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(404);
    });
  });

  describe("PATCH /api/v1/alerts/:id", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/alerts/alert-001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "acknowledged" }),
      });
      expect(res.status).toBe(401);
    });

    it("updates alert status to acknowledged", async () => {
      vi.mocked(updateAlertStatus).mockResolvedValue({
        ...mockAlert,
        status: "acknowledged",
        acknowledgedAt: "2026-01-15T01:00:00.000Z",
      });

      const res = await app.request("/api/v1/alerts/alert-001", {
        method: "PATCH",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ status: "acknowledged" }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBe("acknowledged");
    });

    it("returns 400 for invalid status", async () => {
      const res = await app.request("/api/v1/alerts/alert-001", {
        method: "PATCH",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ status: "invalid" }),
      });
      expect(res.status).toBe(400);
    });

    it("returns 400 for missing status", async () => {
      const res = await app.request("/api/v1/alerts/alert-001", {
        method: "PATCH",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      expect(res.status).toBe(400);
    });

    it("returns 404 when alert not found", async () => {
      vi.mocked(updateAlertStatus).mockResolvedValue(null);

      const res = await app.request("/api/v1/alerts/nonexistent", {
        method: "PATCH",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ status: "resolved" }),
      });
      expect(res.status).toBe(404);
    });
  });

  describe("DELETE /api/v1/alerts/:id", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/alerts/alert-001", {
        method: "DELETE",
      });
      expect(res.status).toBe(401);
    });

    it("deletes an alert", async () => {
      vi.mocked(deleteAlert).mockResolvedValue(true);

      const res = await app.request("/api/v1/alerts/alert-001", {
        method: "DELETE",
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
    });

    it("returns 404 when alert not found", async () => {
      vi.mocked(deleteAlert).mockResolvedValue(false);

      const res = await app.request("/api/v1/alerts/nonexistent", {
        method: "DELETE",
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(404);
    });
  });
});
