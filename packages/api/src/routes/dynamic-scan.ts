import { Hono } from "hono";
import type { IoEventType } from "@clawsec/shared";
import {
  ingestEvent,
  getEvents,
  getEventStats,
} from "../services/dynamic-scan-service.js";

const dynamicScanRoutes = new Hono();

const VALID_EVENT_TYPES = new Set<string>([
  "stdin",
  "stdout",
  "stderr",
  "file_read",
  "file_write",
  "network_request",
  "network_response",
  "command_exec",
]);

// POST /events - Ingest a new I/O event
dynamicScanRoutes.post("/events", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const body = await c.req.json<{
    agentName?: string;
    pid?: number;
    eventType?: string;
    content?: string;
    source?: string;
  }>();

  if (!body.agentName || typeof body.agentName !== "string" || body.agentName.trim() === "") {
    return c.json({ error: "agentName is required and must be a non-empty string", status: 400 }, 400);
  }

  if (!body.content || typeof body.content !== "string" || body.content.trim() === "") {
    return c.json({ error: "content is required and must be a non-empty string", status: 400 }, 400);
  }

  if (!body.eventType || !VALID_EVENT_TYPES.has(body.eventType)) {
    return c.json(
      { error: `eventType must be one of: ${[...VALID_EVENT_TYPES].join(", ")}`, status: 400 },
      400,
    );
  }

  const result = await ingestEvent(user.id, {
    agentName: body.agentName,
    pid: body.pid,
    eventType: body.eventType as IoEventType,
    content: body.content,
    source: body.source,
  });

  return c.json(result, 201);
});

// GET /events - List events with optional filters
dynamicScanRoutes.get("/events", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const eventType = c.req.query("eventType") as IoEventType | undefined;
  const hasDetections = c.req.query("hasDetections");
  const limit = c.req.query("limit") ? parseInt(c.req.query("limit")!, 10) : undefined;
  const offset = c.req.query("offset") ? parseInt(c.req.query("offset")!, 10) : undefined;

  const result = await getEvents(user.id, {
    eventType,
    hasDetections: hasDetections !== undefined ? hasDetections === "true" : undefined,
    limit,
    offset,
  });

  return c.json(result);
});

// GET /stats - Event statistics
dynamicScanRoutes.get("/stats", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const stats = await getEventStats(user.id);
  return c.json(stats);
});

export { dynamicScanRoutes };
