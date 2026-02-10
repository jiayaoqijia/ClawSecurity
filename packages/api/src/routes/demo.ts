import { Hono } from "hono";
import { createScan } from "../services/scan-service.js";
import { rateLimiter } from "../middleware/rate-limiter.js";

const demo = new Hono();

const repoUrlPattern = /^(https:\/\/|git@)[\w.\-/:@]+$/;

// Strict rate limit for unauthenticated demo scans: 3 per IP per hour
demo.use("/scan", rateLimiter({ windowMs: 60 * 60 * 1000, maxRequests: 3 }));

demo.post("/scan", async (c) => {
  const body = await c.req.json<Partial<{ repoUrl: string }>>();
  if (!body.repoUrl || typeof body.repoUrl !== "string") {
    return c.json({ error: "repoUrl is required", status: 400 }, 400);
  }
  if (!repoUrlPattern.test(body.repoUrl)) {
    return c.json({ error: "Invalid repository URL", status: 400 }, 400);
  }

  const result = await createScan(body.repoUrl);

  return c.json(
    {
      scanId: result.id,
      status: "queued",
      message: "Demo scan queued. Poll GET /api/v1/scan/:id for progress.",
    },
    201,
  );
});

export { demo };
