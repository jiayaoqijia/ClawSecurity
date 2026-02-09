import { Hono } from "hono";
import type { ScanRequest } from "@clawsec/shared";
import { createScan, getScan, getScanFindings } from "../services/scan-service.js";
import { logAuditAction } from "../services/audit-service.js";

const scan = new Hono();

const repoUrlPattern = /^(https:\/\/|git@)[\w.\-/:@]+$/;

scan.post("/", async (c) => {
  const body = await c.req.json<Partial<ScanRequest>>();
  if (!body.repoUrl || typeof body.repoUrl !== "string") {
    return c.json({ error: "repoUrl is required", status: 400 }, 400);
  }
  if (!repoUrlPattern.test(body.repoUrl)) {
    return c.json({ error: "Invalid repository URL", status: 400 }, 400);
  }

  const result = await createScan(body.repoUrl);

  logAuditAction({
    action: "scan.created",
    resource: "scan",
    resourceId: result.id,
    details: { repoUrl: body.repoUrl },
    ipAddress: c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? c.req.header("x-real-ip") ?? null,
    userAgent: c.req.header("user-agent") ?? null,
  });

  return c.json(result, 201);
});

scan.get("/:id", async (c) => {
  const id = c.req.param("id");
  const result = await getScan(id);
  if (!result) {
    return c.json({ error: "Scan not found", status: 404 }, 404);
  }
  return c.json(result);
});

scan.get("/:id/findings", async (c) => {
  const id = c.req.param("id");
  const severity = c.req.query("severity");
  const limit = c.req.query("limit");
  const offset = c.req.query("offset");

  const results = await getScanFindings(id, {
    severity,
    limit: limit ? parseInt(limit, 10) : undefined,
    offset: offset ? parseInt(offset, 10) : undefined,
  });

  return c.json(results);
});

export { scan };
