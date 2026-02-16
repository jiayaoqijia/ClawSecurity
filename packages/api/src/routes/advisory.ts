import { Hono } from "hono";
import type { AdvisorySeverity, AdvisoryType } from "@clawsec/shared";
import {
  getAdvisories,
  getAdvisory,
  getAdvisoryFeed,
  pollNvdAdvisories,
} from "../services/advisory-service.js";

const advisoryRoutes = new Hono();

// GET / - List advisories with optional filters
advisoryRoutes.get("/", async (c) => {
  const severity = c.req.query("severity") as AdvisorySeverity | undefined;
  const type = c.req.query("type") as AdvisoryType | undefined;
  const limit = c.req.query("limit") ? parseInt(c.req.query("limit")!, 10) : undefined;
  const offset = c.req.query("offset") ? parseInt(c.req.query("offset")!, 10) : undefined;

  const result = await getAdvisories({ severity, type, limit, offset });
  return c.json(result);
});

// GET /feed.json - Public JSON feed
advisoryRoutes.get("/feed.json", async (c) => {
  const feed = await getAdvisoryFeed();
  return c.json({
    feed_version: "1.0",
    generator: "ClawSecurity Advisory Feed",
    updated_at: new Date().toISOString(),
    entries: feed,
  });
});

// POST /poll - Trigger manual NVD poll (requires auth)
advisoryRoutes.post("/poll", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const created = await pollNvdAdvisories();
  return c.json({
    success: true,
    created: created.length,
    advisories: created,
  });
});

// GET /:id - Get single advisory
advisoryRoutes.get("/:id", async (c) => {
  const advisory = await getAdvisory(c.req.param("id"));
  if (!advisory) {
    return c.json({ error: "Advisory not found", status: 404 }, 404);
  }

  return c.json(advisory);
});

export { advisoryRoutes };
