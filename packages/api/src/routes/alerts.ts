import { Hono } from "hono";
import type { AlertSeverity, AlertStatus, AlertType, AlertSource } from "@clawsec/shared";
import {
  getAlerts,
  getAlert,
  getAlertStats,
  updateAlertStatus,
  deleteAlert,
} from "../services/alert-service.js";

const alertRoutes = new Hono();

// GET / - List alerts with optional filters
alertRoutes.get("/", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const severity = c.req.query("severity") as AlertSeverity | undefined;
  const status = c.req.query("status") as AlertStatus | undefined;
  const type = c.req.query("type") as AlertType | undefined;
  const source = c.req.query("source") as AlertSource | undefined;
  const limit = c.req.query("limit") ? parseInt(c.req.query("limit")!, 10) : undefined;
  const offset = c.req.query("offset") ? parseInt(c.req.query("offset")!, 10) : undefined;

  const result = await getAlerts(user.id, { severity, status, type, source, limit, offset });
  return c.json(result.alerts);
});

// GET /stats - Alert statistics
alertRoutes.get("/stats", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const stats = await getAlertStats(user.id);
  return c.json({
    total: stats.total,
    open: stats.byStatus.open,
    acknowledged: stats.byStatus.acknowledged,
    resolved: stats.byStatus.resolved,
    dismissed: stats.byStatus.dismissed,
    critical: stats.bySeverity.critical,
    high: stats.bySeverity.high,
    medium: stats.bySeverity.medium,
    low: stats.bySeverity.low,
  });
});

// GET /:id - Get single alert
alertRoutes.get("/:id", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const alert = await getAlert(c.req.param("id"));
  if (!alert) {
    return c.json({ error: "Alert not found", status: 404 }, 404);
  }

  return c.json(alert);
});

const VALID_UPDATE_STATUSES = new Set<string>(["acknowledged", "resolved", "dismissed"]);

// PATCH /:id - Update alert status
alertRoutes.patch("/:id", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const body = await c.req.json<{ status?: string }>();
  if (!body.status || !VALID_UPDATE_STATUSES.has(body.status)) {
    return c.json(
      { error: "status must be 'acknowledged', 'resolved', or 'dismissed'", status: 400 },
      400,
    );
  }

  const updated = await updateAlertStatus(c.req.param("id"), body.status as AlertStatus);
  if (!updated) {
    return c.json({ error: "Alert not found", status: 404 }, 404);
  }

  return c.json(updated);
});

// DELETE /:id - Delete alert
alertRoutes.delete("/:id", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const deleted = await deleteAlert(c.req.param("id"));
  if (!deleted) {
    return c.json({ error: "Alert not found", status: 404 }, 404);
  }

  return c.json({ success: true });
});

export { alertRoutes };
