import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock the schedule service
vi.mock("../services/schedule-service.js", () => ({
  createSchedule: vi.fn(),
  listSchedules: vi.fn(),
  getSchedule: vi.fn(),
  updateSchedule: vi.fn(),
  deleteSchedule: vi.fn(),
}));

const {
  createSchedule,
  listSchedules,
  getSchedule,
  updateSchedule,
  deleteSchedule,
} = await import("../services/schedule-service.js");

const { schedules } = await import("./schedules.js");

const mockUser = { id: "user-001", email: "test@test.com", name: "Test", role: "user", createdAt: "2026-01-01" };

function buildApp(user: typeof mockUser | null = mockUser) {
  const app = new Hono();
  // Inject mock user into context
  app.use("*", async (c, next) => {
    c.set("user", user);
    return next();
  });
  app.route("/api/v1/schedules", schedules);
  return app;
}

const scheduleRecord = {
  id: "sched-001",
  userId: "user-001",
  repoUrl: "https://github.com/test/repo",
  cronExpression: "0 0 * * *",
  engines: ["semgrep", "trivy", "osv-scanner"],
  enabled: true,
  lastRunAt: null,
  nextRunAt: "2026-01-16T00:00:00.000Z",
  createdAt: "2026-01-15T00:00:00.000Z",
  updatedAt: "2026-01-15T00:00:00.000Z",
};

describe("schedule routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("POST /api/v1/schedules", () => {
    it("creates a schedule with valid input", async () => {
      const app = buildApp();
      vi.mocked(createSchedule).mockResolvedValue(scheduleRecord);

      const res = await app.request("/api/v1/schedules", {
        method: "POST",
        body: JSON.stringify({
          repoUrl: "https://github.com/test/repo",
          cronExpression: "0 0 * * *",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.id).toBe("sched-001");
      expect(body.cronExpression).toBe("0 0 * * *");
    });

    it("creates a schedule with optional engines and enabled fields", async () => {
      const app = buildApp();
      const customRecord = {
        ...scheduleRecord,
        engines: ["semgrep"],
        enabled: false,
      };
      vi.mocked(createSchedule).mockResolvedValue(customRecord);

      const res = await app.request("/api/v1/schedules", {
        method: "POST",
        body: JSON.stringify({
          repoUrl: "https://github.com/test/repo",
          cronExpression: "0 0 * * *",
          engines: ["semgrep"],
          enabled: false,
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.engines).toEqual(["semgrep"]);
      expect(body.enabled).toBe(false);
    });

    it("accepts git@ style repoUrl", async () => {
      const app = buildApp();
      vi.mocked(createSchedule).mockResolvedValue({
        ...scheduleRecord,
        repoUrl: "git@github.com:test/repo.git",
      });

      const res = await app.request("/api/v1/schedules", {
        method: "POST",
        body: JSON.stringify({
          repoUrl: "git@github.com:test/repo.git",
          cronExpression: "0 0 * * *",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(201);
    });

    it("passes userId from auth context to createSchedule", async () => {
      const app = buildApp();
      vi.mocked(createSchedule).mockResolvedValue(scheduleRecord);

      await app.request("/api/v1/schedules", {
        method: "POST",
        body: JSON.stringify({
          repoUrl: "https://github.com/test/repo",
          cronExpression: "0 0 * * *",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(vi.mocked(createSchedule)).toHaveBeenCalledWith(
        expect.objectContaining({ userId: "user-001" }),
      );
    });

    it("rejects missing repoUrl", async () => {
      const app = buildApp();
      const res = await app.request("/api/v1/schedules", {
        method: "POST",
        body: JSON.stringify({ cronExpression: "0 0 * * *" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("repoUrl is required");
    });

    it("rejects invalid repoUrl", async () => {
      const app = buildApp();
      const res = await app.request("/api/v1/schedules", {
        method: "POST",
        body: JSON.stringify({
          repoUrl: "not-valid",
          cronExpression: "0 0 * * *",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid repository URL");
    });

    it("rejects missing cronExpression", async () => {
      const app = buildApp();
      const res = await app.request("/api/v1/schedules", {
        method: "POST",
        body: JSON.stringify({ repoUrl: "https://github.com/test/repo" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("cronExpression is required");
    });

    it("rejects invalid cron expression", async () => {
      const app = buildApp();
      const res = await app.request("/api/v1/schedules", {
        method: "POST",
        body: JSON.stringify({
          repoUrl: "https://github.com/test/repo",
          cronExpression: "invalid",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid cron expression");
    });

    it("rejects cron expression with too few fields", async () => {
      const app = buildApp();
      const res = await app.request("/api/v1/schedules", {
        method: "POST",
        body: JSON.stringify({
          repoUrl: "https://github.com/test/repo",
          cronExpression: "0 0 *",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid cron expression");
    });

    it("returns 401 without auth", async () => {
      const app = buildApp(null);
      const res = await app.request("/api/v1/schedules", {
        method: "POST",
        body: JSON.stringify({
          repoUrl: "https://github.com/test/repo",
          cronExpression: "0 0 * * *",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(401);
    });
  });

  describe("GET /api/v1/schedules", () => {
    it("lists user schedules", async () => {
      const app = buildApp();
      vi.mocked(listSchedules).mockResolvedValue([scheduleRecord]);

      const res = await app.request("/api/v1/schedules");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(1);
      expect(body[0].id).toBe("sched-001");
      expect(vi.mocked(listSchedules)).toHaveBeenCalledWith("user-001");
    });

    it("returns empty array when no schedules exist", async () => {
      const app = buildApp();
      vi.mocked(listSchedules).mockResolvedValue([]);

      const res = await app.request("/api/v1/schedules");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual([]);
    });

    it("returns 401 without auth", async () => {
      const app = buildApp(null);
      const res = await app.request("/api/v1/schedules");

      expect(res.status).toBe(401);
    });
  });

  describe("GET /api/v1/schedules/:id", () => {
    it("returns schedule by id", async () => {
      const app = buildApp();
      vi.mocked(getSchedule).mockResolvedValue(scheduleRecord);

      const res = await app.request("/api/v1/schedules/sched-001");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.id).toBe("sched-001");
    });

    it("returns 404 for non-existent schedule", async () => {
      const app = buildApp();
      vi.mocked(getSchedule).mockResolvedValue(null);

      const res = await app.request("/api/v1/schedules/nonexistent");

      expect(res.status).toBe(404);
    });

    it("returns 404 if schedule belongs to different user", async () => {
      const app = buildApp();
      vi.mocked(getSchedule).mockResolvedValue({ ...scheduleRecord, userId: "other-user" });

      const res = await app.request("/api/v1/schedules/sched-001");

      expect(res.status).toBe(404);
    });

    it("returns 401 without auth", async () => {
      const app = buildApp(null);
      const res = await app.request("/api/v1/schedules/sched-001");

      expect(res.status).toBe(401);
    });
  });

  describe("PUT /api/v1/schedules/:id", () => {
    it("updates schedule", async () => {
      const app = buildApp();
      vi.mocked(updateSchedule).mockResolvedValue({
        ...scheduleRecord,
        cronExpression: "30 * * * *",
      });

      const res = await app.request("/api/v1/schedules/sched-001", {
        method: "PUT",
        body: JSON.stringify({ cronExpression: "30 * * * *" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.cronExpression).toBe("30 * * * *");
      expect(vi.mocked(updateSchedule)).toHaveBeenCalledWith("sched-001", "user-001", {
        cronExpression: "30 * * * *",
        engines: undefined,
        enabled: undefined,
      });
    });

    it("updates enabled field", async () => {
      const app = buildApp();
      vi.mocked(updateSchedule).mockResolvedValue({
        ...scheduleRecord,
        enabled: false,
      });

      const res = await app.request("/api/v1/schedules/sched-001", {
        method: "PUT",
        body: JSON.stringify({ enabled: false }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.enabled).toBe(false);
    });

    it("updates engines list", async () => {
      const app = buildApp();
      vi.mocked(updateSchedule).mockResolvedValue({
        ...scheduleRecord,
        engines: ["trivy"],
      });

      const res = await app.request("/api/v1/schedules/sched-001", {
        method: "PUT",
        body: JSON.stringify({ engines: ["trivy"] }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.engines).toEqual(["trivy"]);
    });

    it("returns 404 when not found", async () => {
      const app = buildApp();
      vi.mocked(updateSchedule).mockResolvedValue(null);

      const res = await app.request("/api/v1/schedules/nonexistent", {
        method: "PUT",
        body: JSON.stringify({ enabled: false }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(404);
    });

    it("rejects invalid cron expression on update", async () => {
      const app = buildApp();

      const res = await app.request("/api/v1/schedules/sched-001", {
        method: "PUT",
        body: JSON.stringify({ cronExpression: "bad" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid cron expression");
    });

    it("returns 401 without auth", async () => {
      const app = buildApp(null);
      const res = await app.request("/api/v1/schedules/sched-001", {
        method: "PUT",
        body: JSON.stringify({ enabled: false }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(401);
    });
  });

  describe("DELETE /api/v1/schedules/:id", () => {
    it("deletes schedule", async () => {
      const app = buildApp();
      vi.mocked(deleteSchedule).mockResolvedValue(true);

      const res = await app.request("/api/v1/schedules/sched-001", {
        method: "DELETE",
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(vi.mocked(deleteSchedule)).toHaveBeenCalledWith("sched-001", "user-001");
    });

    it("returns 404 when not found", async () => {
      const app = buildApp();
      vi.mocked(deleteSchedule).mockResolvedValue(false);

      const res = await app.request("/api/v1/schedules/nonexistent", {
        method: "DELETE",
      });

      expect(res.status).toBe(404);
    });

    it("returns 401 without auth", async () => {
      const app = buildApp(null);
      const res = await app.request("/api/v1/schedules/sched-001", {
        method: "DELETE",
      });

      expect(res.status).toBe(401);
    });
  });
});
