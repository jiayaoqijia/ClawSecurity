import { Hono } from "hono";
import {
  createSchedule,
  listSchedules,
  getSchedule,
  updateSchedule,
  deleteSchedule,
} from "../services/schedule-service.js";

const schedules = new Hono();

const repoUrlPattern = /^(https:\/\/|git@)[\w.\-/:@]+$/;

// Validate cron expression: must be 5 space-separated fields
function isValidCron(expr: string): boolean {
  return expr.trim().split(/\s+/).length === 5;
}

schedules.post("/", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const body = await c.req.json<{
    repoUrl?: string;
    cronExpression?: string;
    engines?: string[];
    enabled?: boolean;
  }>();

  if (!body.repoUrl || typeof body.repoUrl !== "string") {
    return c.json({ error: "repoUrl is required", status: 400 }, 400);
  }
  if (!repoUrlPattern.test(body.repoUrl)) {
    return c.json({ error: "Invalid repository URL", status: 400 }, 400);
  }
  if (!body.cronExpression || typeof body.cronExpression !== "string") {
    return c.json({ error: "cronExpression is required", status: 400 }, 400);
  }
  if (!isValidCron(body.cronExpression)) {
    return c.json({ error: "Invalid cron expression", status: 400 }, 400);
  }

  const result = await createSchedule({
    userId: user.id,
    repoUrl: body.repoUrl,
    cronExpression: body.cronExpression,
    engines: body.engines,
    enabled: body.enabled,
  });

  return c.json(result, 201);
});

schedules.get("/", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const results = await listSchedules(user.id);
  return c.json(results);
});

schedules.get("/:id", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const id = c.req.param("id");
  const result = await getSchedule(id);
  if (!result) {
    return c.json({ error: "Schedule not found", status: 404 }, 404);
  }
  if (result.userId !== user.id) {
    return c.json({ error: "Schedule not found", status: 404 }, 404);
  }
  return c.json(result);
});

schedules.put("/:id", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const id = c.req.param("id");
  const body = await c.req.json<{
    cronExpression?: string;
    engines?: string[];
    enabled?: boolean;
  }>();

  if (body.cronExpression && !isValidCron(body.cronExpression)) {
    return c.json({ error: "Invalid cron expression", status: 400 }, 400);
  }

  const result = await updateSchedule(id, user.id, {
    cronExpression: body.cronExpression,
    engines: body.engines,
    enabled: body.enabled,
  });

  if (!result) {
    return c.json({ error: "Schedule not found", status: 404 }, 404);
  }

  return c.json(result);
});

schedules.delete("/:id", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const id = c.req.param("id");
  const deleted = await deleteSchedule(id, user.id);

  if (!deleted) {
    return c.json({ error: "Schedule not found", status: 404 }, 404);
  }

  return c.json({ success: true });
});

export { schedules };
