import { Hono } from "hono";
import { z } from "zod";
import {
  createSchedule,
  listSchedules,
  getSchedule,
  updateSchedule,
  deleteSchedule,
} from "../services/schedule-service.js";

const schedules = new Hono();

const repoUrlPattern = /^(https:\/\/|git@)[\w.\-/:@]+$/;

const cronSchema = z.string().refine(
  (val) => val.trim().split(/\s+/).length === 5,
  { message: "Invalid cron expression" },
);

const createScheduleSchema = z.object({
  repoUrl: z.string({ error: "repoUrl is required" }).regex(repoUrlPattern, "Invalid repository URL"),
  cronExpression: z.string({ error: "cronExpression is required" }).refine(
    (val) => val.trim().split(/\s+/).length === 5,
    { message: "Invalid cron expression" },
  ),
  engines: z.array(z.string()).optional(),
  enabled: z.boolean().optional(),
});

const updateScheduleSchema = z.object({
  cronExpression: cronSchema.optional(),
  engines: z.array(z.string()).optional(),
  enabled: z.boolean().optional(),
});

schedules.post("/", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const raw = await c.req.json();
  const parsed = createScheduleSchema.safeParse(raw);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((e) => e.message).join(", ");
    return c.json({ error: msg, status: 400 }, 400);
  }

  const body = parsed.data;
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
  const raw = await c.req.json();
  const parsed = updateScheduleSchema.safeParse(raw);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((e) => e.message).join(", ");
    return c.json({ error: msg, status: 400 }, 400);
  }

  const body = parsed.data;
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
