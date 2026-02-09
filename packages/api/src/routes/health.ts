import { Hono } from "hono";
import { db } from "../db/index.js";
import { sql } from "drizzle-orm";
import { isShuttingDown } from "../shutdown.js";

const health = new Hono();

health.get("/", (c) => {
  return c.json({ status: "ok", timestamp: new Date().toISOString() });
});

health.get("/ready", async (c) => {
  try {
    await db.execute(sql`SELECT 1`);
    return c.json({ status: "ready" });
  } catch {
    return c.json({ status: "unavailable", error: "database connection failed" }, 503);
  }
});

export { health };

// Standalone healthz route for Kubernetes-style readiness probes
const healthz = new Hono();

healthz.get("/", (c) => {
  if (isShuttingDown()) {
    return c.json({ status: "shutting_down" }, 503);
  }
  return c.json({ status: "ok" });
});

export { healthz };
