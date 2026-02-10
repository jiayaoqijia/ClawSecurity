import crypto from "node:crypto";
import { eq, desc, sql, and } from "drizzle-orm";
import type {
  Alert,
  AlertType,
  AlertSeverity,
  AlertStatus,
  AlertSource,
  AlertStats,
} from "@clawsec/shared";
import { db } from "../db/index.js";
import { alerts } from "../db/schema.js";

function toAlert(row: typeof alerts.$inferSelect): Alert {
  return {
    id: row.id,
    userId: row.userId,
    type: row.type as AlertType,
    severity: row.severity as AlertSeverity,
    status: row.status as AlertStatus,
    title: row.title,
    description: row.description,
    source: row.source as AlertSource,
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    findingId: row.findingId ?? null,
    acknowledgedAt: row.acknowledgedAt?.toISOString() ?? null,
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    createdAt: row.createdAt?.toISOString() ?? "",
    updatedAt: row.updatedAt?.toISOString() ?? "",
  };
}

export interface CreateAlertInput {
  userId: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  description: string;
  source: AlertSource;
  metadata?: Record<string, unknown>;
  findingId?: string;
}

export async function createAlert(data: CreateAlertInput): Promise<Alert> {
  const id = crypto.randomUUID();
  const [row] = await db
    .insert(alerts)
    .values({
      id,
      userId: data.userId,
      type: data.type,
      severity: data.severity,
      status: "open",
      title: data.title,
      description: data.description,
      source: data.source,
      metadata: data.metadata ?? {},
      findingId: data.findingId ?? null,
    })
    .returning();

  if (!row) throw new Error("Failed to create alert");
  return toAlert(row);
}

export interface AlertFilters {
  severity?: AlertSeverity;
  status?: AlertStatus;
  type?: AlertType;
  source?: AlertSource;
  limit?: number;
  offset?: number;
}

export async function getAlerts(
  userId: string,
  filters?: AlertFilters,
): Promise<{ alerts: Alert[]; total: number }> {
  const conditions = [eq(alerts.userId, userId)];
  if (filters?.severity) conditions.push(eq(alerts.severity, filters.severity));
  if (filters?.status) conditions.push(eq(alerts.status, filters.status));
  if (filters?.type) conditions.push(eq(alerts.type, filters.type));
  if (filters?.source) conditions.push(eq(alerts.source, filters.source));

  const where = conditions.length === 1 ? conditions[0]! : and(...conditions)!;
  const limit = filters?.limit ?? 50;
  const offset = filters?.offset ?? 0;

  const rows = await db
    .select()
    .from(alerts)
    .where(where)
    .orderBy(desc(alerts.createdAt))
    .limit(limit)
    .offset(offset);

  const [countResult] = await db
    .select({ count: sql<number>`count(*)` })
    .from(alerts)
    .where(where);

  return {
    alerts: rows.map(toAlert),
    total: Number(countResult?.count ?? 0),
  };
}

export async function getAlert(id: string): Promise<Alert | null> {
  const [row] = await db.select().from(alerts).where(eq(alerts.id, id));
  return row ? toAlert(row) : null;
}

export async function updateAlertStatus(
  id: string,
  status: AlertStatus,
): Promise<Alert | null> {
  const updates: Record<string, unknown> = {
    status,
    updatedAt: new Date(),
  };

  if (status === "acknowledged") {
    updates.acknowledgedAt = new Date();
  } else if (status === "resolved") {
    updates.resolvedAt = new Date();
  }

  const [row] = await db
    .update(alerts)
    .set(updates)
    .where(eq(alerts.id, id))
    .returning();

  return row ? toAlert(row) : null;
}

export async function deleteAlert(id: string): Promise<boolean> {
  const result = await db.delete(alerts).where(eq(alerts.id, id)).returning();
  return result.length > 0;
}

export async function getAlertStats(userId: string): Promise<AlertStats> {
  const rows = await db.select().from(alerts).where(eq(alerts.userId, userId));

  const stats: AlertStats = {
    total: rows.length,
    byStatus: { open: 0, acknowledged: 0, resolved: 0, dismissed: 0 },
    bySeverity: { critical: 0, high: 0, medium: 0, low: 0, info: 0 },
    byType: {},
  };

  for (const row of rows) {
    const status = row.status as AlertStatus;
    const severity = row.severity as AlertSeverity;
    const type = row.type as AlertType;

    if (status in stats.byStatus) stats.byStatus[status]++;
    if (severity in stats.bySeverity) stats.bySeverity[severity]++;
    stats.byType[type] = (stats.byType[type] ?? 0) + 1;
  }

  return stats;
}

export async function getRecentAlerts(
  userId: string,
  limit = 10,
): Promise<Alert[]> {
  const rows = await db
    .select()
    .from(alerts)
    .where(eq(alerts.userId, userId))
    .orderBy(desc(alerts.createdAt))
    .limit(limit);

  return rows.map(toAlert);
}
