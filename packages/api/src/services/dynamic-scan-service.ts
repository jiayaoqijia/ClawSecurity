import crypto from "node:crypto";
import { eq, desc, sql, and } from "drizzle-orm";
import type {
  IoEvent,
  IoEventType,
  IoEventStats,
  SensitiveDataDetection,
} from "@clawsec/shared";
import { detectSensitiveData } from "@clawsec/scanner";
import { db } from "../db/index.js";
import { ioEvents } from "../db/schema.js";
import { createAlert } from "./alert-service.js";

function toIoEvent(row: typeof ioEvents.$inferSelect): IoEvent {
  return {
    id: row.id,
    userId: row.userId,
    agentName: row.agentName,
    pid: row.pid ?? null,
    eventType: row.eventType as IoEventType,
    content: row.content,
    contentHash: row.contentHash,
    detections: (row.detections as SensitiveDataDetection[]) ?? [],
    alertId: row.alertId ?? null,
    source: row.source ?? "desktop-agent",
    createdAt: row.createdAt?.toISOString() ?? "",
  };
}

export interface IngestEventInput {
  agentName: string;
  pid?: number;
  eventType: IoEventType;
  content: string;
  source?: string;
}

export async function ingestEvent(
  userId: string,
  data: IngestEventInput,
): Promise<{ event: IoEvent; alert: { id: string } | null }> {
  const id = crypto.randomUUID();
  const contentHash = crypto
    .createHash("sha256")
    .update(data.content)
    .digest("hex");

  // Run sensitive data detection
  const detections = detectSensitiveData(data.content);
  let alertId: string | null = null;

  // If detections found, auto-create an alert
  if (detections.length > 0) {
    const patternNames = detections.map((d) => d.patternName).join(", ");
    const alert = await createAlert({
      userId,
      type: "sensitive_data_leak",
      severity: "high",
      title: `Sensitive data detected in ${data.agentName} ${data.eventType}`,
      description: `Detected patterns: ${patternNames}`,
      source: "dynamic_scan",
      metadata: { detections, agentName: data.agentName, eventType: data.eventType },
    });
    alertId = alert.id;
  }

  const [row] = await db
    .insert(ioEvents)
    .values({
      id,
      userId,
      agentName: data.agentName,
      pid: data.pid ?? null,
      eventType: data.eventType,
      content: data.content,
      contentHash,
      detections: detections as unknown[],
      alertId,
      source: data.source ?? "desktop-agent",
    })
    .returning();

  if (!row) throw new Error("Failed to insert IO event");

  return {
    event: toIoEvent(row),
    alert: alertId ? { id: alertId } : null,
  };
}

export interface EventFilters {
  eventType?: IoEventType;
  hasDetections?: boolean;
  limit?: number;
  offset?: number;
}

export async function getEvents(
  userId: string,
  filters?: EventFilters,
): Promise<{ events: IoEvent[]; total: number }> {
  const conditions = [eq(ioEvents.userId, userId)];
  if (filters?.eventType) {
    conditions.push(eq(ioEvents.eventType, filters.eventType));
  }

  const where = conditions.length === 1 ? conditions[0]! : and(...conditions)!;
  const limit = filters?.limit ?? 50;
  const offset = filters?.offset ?? 0;

  let rows = await db
    .select()
    .from(ioEvents)
    .where(where)
    .orderBy(desc(ioEvents.createdAt))
    .limit(limit)
    .offset(offset);

  // Filter hasDetections in-memory since jsonb array length filtering varies by DB
  if (filters?.hasDetections !== undefined) {
    rows = rows.filter((r) => {
      const dets = r.detections as unknown[];
      return filters.hasDetections ? dets.length > 0 : dets.length === 0;
    });
  }

  const [countResult] = await db
    .select({ count: sql<number>`count(*)` })
    .from(ioEvents)
    .where(where);

  return {
    events: rows.map(toIoEvent),
    total: Number(countResult?.count ?? 0),
  };
}

export async function getEventStats(userId: string): Promise<IoEventStats> {
  const rows = await db
    .select()
    .from(ioEvents)
    .where(eq(ioEvents.userId, userId));

  const stats: IoEventStats = {
    totalEvents: rows.length,
    eventsWithDetections: 0,
    alertsGenerated: 0,
    byEventType: {},
  };

  for (const row of rows) {
    const eventType = row.eventType as IoEventType;
    stats.byEventType[eventType] = (stats.byEventType[eventType] ?? 0) + 1;

    const dets = row.detections as unknown[];
    if (dets.length > 0) {
      stats.eventsWithDetections++;
    }
    if (row.alertId) {
      stats.alertsGenerated++;
    }
  }

  return stats;
}
