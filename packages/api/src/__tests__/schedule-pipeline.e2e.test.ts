import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock schedule-service
vi.mock("../services/schedule-service.js", () => ({
  createSchedule: vi.fn(),
  listSchedules: vi.fn(),
  getSchedule: vi.fn(),
  updateSchedule: vi.fn(),
  deleteSchedule: vi.fn(),
  getReadySchedules: vi.fn(),
}));

const {
  createSchedule,
  listSchedules,
  updateSchedule,
  deleteSchedule,
} = await import("../services/schedule-service.js");
const { schedules } = await import("../routes/schedules.js");

function buildApp() {
  const app = new Hono();
  // Inject fake user for auth-required routes
  app.use("/api/v1/schedules/*", async (c, next) => {
    c.set("user", { id: "user-001", email: "test@example.com", name: "Test", role: "user", createdAt: "2026-01-15T00:00:00.000Z" });
    await next();
  });
  app.use("/api/v1/schedules", async (c, next) => {
    c.set("user", { id: "user-001", email: "test@example.com", name: "Test", role: "user", createdAt: "2026-01-15T00:00:00.000Z" });
    await next();
  });
  app.route("/api/v1/schedules", schedules);
  return app;
}

describe("schedule pipeline (e2e)", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("POST / creates a schedule with cron expression", async () => {
    const mockSchedule = {
      id: "sched-001",
      userId: "user-001",
      repoUrl: "https://github.com/test/repo",
      cronExpression: "0 2 * * *",
      engines: ["semgrep", "trivy"],
      enabled: true,
      lastRunAt: null,
      nextRunAt: "2026-01-16T02:00:00.000Z",
      createdAt: "2026-01-15T00:00:00.000Z",
      updatedAt: "2026-01-15T00:00:00.000Z",
    };

    vi.mocked(createSchedule).mockResolvedValue(mockSchedule);

    const res = await app.request("/api/v1/schedules", {
      method: "POST",
      body: JSON.stringify({
        repoUrl: "https://github.com/test/repo",
        cronExpression: "0 2 * * *",
        engines: ["semgrep", "trivy"],
      }),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.id).toBe("sched-001");
    expect(body.cronExpression).toBe("0 2 * * *");
    expect(body.engines).toEqual(["semgrep", "trivy"]);
    expect(vi.mocked(createSchedule)).toHaveBeenCalledWith({
      userId: "user-001",
      repoUrl: "https://github.com/test/repo",
      cronExpression: "0 2 * * *",
      engines: ["semgrep", "trivy"],
      enabled: undefined,
    });
  });

  it("GET / lists schedules for authenticated user", async () => {
    const mockSchedules = [
      {
        id: "sched-001",
        userId: "user-001",
        repoUrl: "https://github.com/test/repo1",
        cronExpression: "0 2 * * *",
        engines: ["semgrep"],
        enabled: true,
        lastRunAt: null,
        nextRunAt: "2026-01-16T02:00:00.000Z",
        createdAt: "2026-01-15T00:00:00.000Z",
        updatedAt: "2026-01-15T00:00:00.000Z",
      },
      {
        id: "sched-002",
        userId: "user-001",
        repoUrl: "https://github.com/test/repo2",
        cronExpression: "30 * * * *",
        engines: ["trivy"],
        enabled: false,
        lastRunAt: "2026-01-15T12:30:00.000Z",
        nextRunAt: "2026-01-15T13:30:00.000Z",
        createdAt: "2026-01-14T00:00:00.000Z",
        updatedAt: "2026-01-15T12:30:00.000Z",
      },
    ];

    vi.mocked(listSchedules).mockResolvedValue(mockSchedules);

    const res = await app.request("/api/v1/schedules");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveLength(2);
    expect(body[0].id).toBe("sched-001");
    expect(body[1].id).toBe("sched-002");
    expect(vi.mocked(listSchedules)).toHaveBeenCalledWith("user-001");
  });

  it("PUT /:id updates schedule cron and enabled flag", async () => {
    const updatedSchedule = {
      id: "sched-001",
      userId: "user-001",
      repoUrl: "https://github.com/test/repo",
      cronExpression: "0 6 * * 1",
      engines: ["semgrep"],
      enabled: false,
      lastRunAt: null,
      nextRunAt: "2026-01-20T06:00:00.000Z",
      createdAt: "2026-01-15T00:00:00.000Z",
      updatedAt: "2026-01-16T00:00:00.000Z",
    };

    vi.mocked(updateSchedule).mockResolvedValue(updatedSchedule);

    const res = await app.request("/api/v1/schedules/sched-001", {
      method: "PUT",
      body: JSON.stringify({
        cronExpression: "0 6 * * 1",
        enabled: false,
      }),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.cronExpression).toBe("0 6 * * 1");
    expect(body.enabled).toBe(false);
    expect(vi.mocked(updateSchedule)).toHaveBeenCalledWith(
      "sched-001",
      "user-001",
      { cronExpression: "0 6 * * 1", engines: undefined, enabled: false },
    );
  });

  it("DELETE /:id removes a schedule", async () => {
    vi.mocked(deleteSchedule).mockResolvedValue(true);

    const res = await app.request("/api/v1/schedules/sched-001", {
      method: "DELETE",
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(vi.mocked(deleteSchedule)).toHaveBeenCalledWith(
      "sched-001",
      "user-001",
    );
  });

  it("POST / rejects invalid cron expression", async () => {
    const res = await app.request("/api/v1/schedules", {
      method: "POST",
      body: JSON.stringify({
        repoUrl: "https://github.com/test/repo",
        cronExpression: "not-a-cron",
      }),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBeDefined();
  });

  it("POST / rejects missing repoUrl", async () => {
    const res = await app.request("/api/v1/schedules", {
      method: "POST",
      body: JSON.stringify({
        cronExpression: "0 2 * * *",
      }),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBeDefined();
  });

  it("POST / rejects missing cronExpression", async () => {
    const res = await app.request("/api/v1/schedules", {
      method: "POST",
      body: JSON.stringify({
        repoUrl: "https://github.com/test/repo",
      }),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBeDefined();
  });

  it("DELETE /:id returns 404 for non-existent schedule", async () => {
    vi.mocked(deleteSchedule).mockResolvedValue(false);

    const res = await app.request("/api/v1/schedules/nonexistent", {
      method: "DELETE",
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe("Schedule not found");
  });
});
