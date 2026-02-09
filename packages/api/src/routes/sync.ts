import { Hono } from "hono";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import {
  syncFindings,
  syncActivity,
  getSyncStatus,
} from "../services/sync-service.js";

const sync = new Hono();

// All sync endpoints require authentication
sync.use("*", requireAuth);

const findingSourceSchema = z.enum([
  "cloud",
  "desktop-watcher",
  "desktop-process",
  "desktop-network",
  "desktop-skill",
]);

const syncFindingSchema = z.object({
  engine: z.string(),
  ruleId: z.string(),
  severity: z.string(),
  filePath: z.string(),
  lineNumber: z.number().int(),
  title: z.string(),
  description: z.string(),
  source: findingSourceSchema,
  fingerprint: z.string().min(1),
  owaspCategory: z.string().optional(),
  cweId: z.string().optional(),
});

const agentActivitySchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  agentName: z.string(),
  pid: z.number().int(),
  action: z.enum(["spawn", "file_write", "network", "exec"]),
  target: z.string(),
  riskScore: z.number(),
  blocked: z.boolean(),
});

const syncFindingsPayloadSchema = z.object({
  scanId: z.string().uuid(),
  findings: z.array(syncFindingSchema),
});

const syncActivityPayloadSchema = z.object({
  activities: z.array(agentActivitySchema),
});

// POST /api/sync/findings - Receive batch findings from desktop agent
sync.post("/findings", async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) {
    return c.json({ error: "Invalid JSON body", status: 400 }, 400);
  }

  const parsed = syncFindingsPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: "Validation failed",
        details: parsed.error.issues.map((i) => i.message),
        status: 400,
      },
      400,
    );
  }

  const result = await syncFindings(parsed.data.scanId, parsed.data.findings);
  return c.json(result);
});

// POST /api/sync/activity - Receive batch activity logs from desktop agent
sync.post("/activity", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const body = await c.req.json().catch(() => null);
  if (!body) {
    return c.json({ error: "Invalid JSON body", status: 400 }, 400);
  }

  const parsed = syncActivityPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: "Validation failed",
        details: parsed.error.issues.map((i) => i.message),
        status: 400,
      },
      400,
    );
  }

  const result = await syncActivity(user.id, parsed.data.activities);
  return c.json(result);
});

// GET /api/sync/status - Get sync status for authenticated user
sync.get("/status", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const status = await getSyncStatus(user.id);
  return c.json(status);
});

export { sync };
