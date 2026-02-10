import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

vi.mock("../services/dynamic-scan-service.js", () => ({
  ingestEvent: vi.fn(),
  getEvents: vi.fn(),
  getEventStats: vi.fn(),
}));

const { ingestEvent, getEvents, getEventStats } = await import(
  "../services/dynamic-scan-service.js"
);
const { dynamicScanRoutes } = await import("./dynamic-scan.js");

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
  app.route("/api/v1/dynamic", dynamicScanRoutes);
  return app;
}

const mockEvent = {
  id: "event-001",
  userId: "user-001",
  agentName: "claude-code",
  pid: 1234,
  eventType: "stdout" as const,
  content: "Hello world",
  contentHash: "abc123",
  detections: [] as { pattern: string; confidence: number; matchedText?: string }[],
  alertId: null as string | null,
  source: "desktop-agent",
  createdAt: "2026-01-15T00:00:00.000Z",
};

describe("dynamic-scan routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("POST /api/v1/dynamic/events", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/dynamic/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentName: "test", eventType: "stdout", content: "hello" }),
      });
      expect(res.status).toBe(401);
    });

    it("ingests a valid event and returns 201", async () => {
      vi.mocked(ingestEvent).mockResolvedValue({
        event: mockEvent,
        alert: null,
      });

      const res = await app.request("/api/v1/dynamic/events", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({
          agentName: "claude-code",
          pid: 1234,
          eventType: "stdout",
          content: "Hello world",
        }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.event.id).toBe("event-001");
      expect(body.alert).toBeNull();
    });

    it("returns 400 for missing agentName", async () => {
      const res = await app.request("/api/v1/dynamic/events", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ eventType: "stdout", content: "test" }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("agentName");
    });

    it("returns 400 for empty content", async () => {
      const res = await app.request("/api/v1/dynamic/events", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ agentName: "test", eventType: "stdout", content: "" }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("content");
    });

    it("returns 400 for invalid eventType", async () => {
      const res = await app.request("/api/v1/dynamic/events", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ agentName: "test", eventType: "invalid", content: "test" }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("eventType");
    });

    it("returns event with alert when detections found", async () => {
      vi.mocked(ingestEvent).mockResolvedValue({
        event: { ...mockEvent, alertId: "alert-001" },
        alert: { id: "alert-001" },
      });

      const res = await app.request("/api/v1/dynamic/events", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({
          agentName: "claude-code",
          eventType: "stdout",
          content: "AKIAIOSFODNN7EXAMPLE",
        }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.alert).not.toBeNull();
      expect(body.alert.id).toBe("alert-001");
    });
  });

  describe("GET /api/v1/dynamic/events", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/dynamic/events");
      expect(res.status).toBe(401);
    });

    it("returns events list", async () => {
      vi.mocked(getEvents).mockResolvedValue({
        events: [mockEvent],
        total: 1,
      });

      const res = await app.request("/api/v1/dynamic/events", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.events).toHaveLength(1);
      expect(body.total).toBe(1);
    });
  });

  describe("GET /api/v1/dynamic/stats", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/dynamic/stats");
      expect(res.status).toBe(401);
    });

    it("returns event stats", async () => {
      vi.mocked(getEventStats).mockResolvedValue({
        totalEvents: 10,
        eventsWithDetections: 2,
        alertsGenerated: 2,
        byEventType: { stdout: 5, command_exec: 3, file_write: 2 },
      });

      const res = await app.request("/api/v1/dynamic/stats", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.totalEvents).toBe(10);
      expect(body.eventsWithDetections).toBe(2);
    });
  });
});
