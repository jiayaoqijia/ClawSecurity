import { Hono } from "hono";
import {
  registerWorker,
  heartbeat,
  listWorkers,
} from "../services/worker-service.js";

const workers = new Hono();

// POST / - Register a new worker
workers.post("/", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const { name, capacity } = body as { name?: unknown; capacity?: unknown };

  if (!name || typeof name !== "string") {
    return c.json({ error: "name is required and must be a string", status: 400 }, 400);
  }

  if (capacity !== undefined && (typeof capacity !== "object" || capacity === null)) {
    return c.json({ error: "capacity must be an object", status: 400 }, 400);
  }

  const worker = await registerWorker(name, capacity as Record<string, unknown> | undefined);
  return c.json(worker, 201);
});

// POST /:id/heartbeat - Worker heartbeat
workers.post("/:id/heartbeat", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => ({}));
  const { currentJobId, metrics } = body as {
    currentJobId?: unknown;
    metrics?: unknown;
  };

  if (currentJobId !== undefined && typeof currentJobId !== "string") {
    return c.json({ error: "currentJobId must be a string", status: 400 }, 400);
  }

  if (metrics !== undefined && (typeof metrics !== "object" || metrics === null)) {
    return c.json({ error: "metrics must be an object", status: 400 }, 400);
  }

  const found = await heartbeat(
    id,
    currentJobId as string | undefined,
    metrics as Record<string, unknown> | undefined,
  );

  if (!found) {
    return c.json({ error: "Worker not found", status: 404 }, 404);
  }

  return c.json({ ok: true });
});

// GET / - List all workers
workers.get("/", async (c) => {
  const list = await listWorkers();
  return c.json(list);
});

export { workers };
