import { Hono } from "hono";
import { getBillingStats, getBillingHistory } from "../services/billing-service.js";

const billing = new Hono();

billing.get("/", async (c) => {
  const stats = await getBillingStats();
  return c.json(stats);
});

billing.get("/history", async (c) => {
  const daysParam = c.req.query("days");
  const method = c.req.query("method");

  const days = daysParam ? parseInt(daysParam, 10) : undefined;
  if (daysParam && (isNaN(days!) || days! <= 0)) {
    return c.json({ error: "days must be a positive integer", status: 400 }, 400);
  }

  if (method && method !== "stripe" && method !== "crypto") {
    return c.json({ error: "method must be 'stripe' or 'crypto'", status: 400 }, 400);
  }

  const history = await getBillingHistory({ days, method });
  return c.json(history);
});

export { billing };
