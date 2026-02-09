import { Hono } from "hono";
import { getPoolStatus } from "../services/pool-manager.js";

const pool = new Hono();

pool.get("/", async (c) => {
  const status = await getPoolStatus();
  return c.json(status);
});

export { pool };
