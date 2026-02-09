import { Hono } from "hono";
import { db } from "../db/index.js";
import { sql } from "drizzle-orm";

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
