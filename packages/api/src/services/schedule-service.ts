import { eq, and, lte } from "drizzle-orm";
import { db } from "../db/index.js";
import { schedules } from "../db/schema.js";

const DEFAULT_ENGINES = ["semgrep", "trivy", "osv-scanner"];

export interface CreateScheduleInput {
  userId: string;
  repoUrl: string;
  cronExpression: string;
  engines?: string[];
  enabled?: boolean;
}

export interface UpdateScheduleInput {
  cronExpression?: string;
  engines?: string[];
  enabled?: boolean;
}

export interface ScheduleRecord {
  id: string;
  userId: string;
  repoUrl: string;
  cronExpression: string;
  engines: string[];
  enabled: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  createdAt: string;
  updatedAt: string;
}

function toRecord(row: typeof schedules.$inferSelect): ScheduleRecord {
  return {
    id: row.id,
    userId: row.userId,
    repoUrl: row.repoUrl,
    cronExpression: row.cronExpression,
    engines: row.engines ?? DEFAULT_ENGINES,
    enabled: row.enabled,
    lastRunAt: row.lastRunAt?.toISOString() ?? null,
    nextRunAt: row.nextRunAt?.toISOString() ?? null,
    createdAt: row.createdAt?.toISOString() ?? "",
    updatedAt: row.updatedAt?.toISOString() ?? "",
  };
}

/** Compute the next run time from a cron expression. Simple interval-based fallback. */
export function computeNextRun(cronExpression: string, from: Date = new Date()): Date {
  // Parse simple cron: minute hour dom month dow
  const parts = cronExpression.trim().split(/\s+/);
  if (parts.length !== 5) {
    // Default to 1 hour from now for invalid cron
    return new Date(from.getTime() + 3600_000);
  }

  const minute = parts[0] === "*" ? -1 : parseInt(parts[0]!, 10);
  const hour = parts[1] === "*" ? -1 : parseInt(parts[1]!, 10);

  const next = new Date(from);
  // Move forward at least 1 minute
  next.setSeconds(0, 0);
  next.setMinutes(next.getMinutes() + 1);

  if (hour >= 0 && minute >= 0) {
    // Specific hour:minute -- find the next occurrence
    next.setMinutes(minute);
    next.setHours(hour);
    if (next <= from) {
      next.setDate(next.getDate() + 1);
    }
  } else if (minute >= 0) {
    // Every hour at :minute
    next.setMinutes(minute);
    if (next <= from) {
      next.setHours(next.getHours() + 1);
    }
  }
  // else: every minute -- next is already set

  return next;
}

export async function createSchedule(input: CreateScheduleInput): Promise<ScheduleRecord> {
  const engines = input.engines ?? DEFAULT_ENGINES;
  const nextRunAt = computeNextRun(input.cronExpression);

  const [row] = await db
    .insert(schedules)
    .values({
      userId: input.userId,
      repoUrl: input.repoUrl,
      cronExpression: input.cronExpression,
      engines,
      enabled: input.enabled ?? true,
      nextRunAt,
    })
    .returning();

  if (!row) throw new Error("Failed to create schedule");
  return toRecord(row);
}

export async function listSchedules(userId: string): Promise<ScheduleRecord[]> {
  const rows = await db
    .select()
    .from(schedules)
    .where(eq(schedules.userId, userId));

  return rows.map(toRecord);
}

export async function getSchedule(id: string): Promise<ScheduleRecord | null> {
  const [row] = await db.select().from(schedules).where(eq(schedules.id, id));
  return row ? toRecord(row) : null;
}

export async function updateSchedule(
  id: string,
  userId: string,
  input: UpdateScheduleInput,
): Promise<ScheduleRecord | null> {
  const [existing] = await db
    .select()
    .from(schedules)
    .where(and(eq(schedules.id, id), eq(schedules.userId, userId)));

  if (!existing) return null;

  const cronExpression = input.cronExpression ?? existing.cronExpression;
  const nextRunAt = input.cronExpression
    ? computeNextRun(input.cronExpression)
    : existing.nextRunAt;

  const [row] = await db
    .update(schedules)
    .set({
      cronExpression,
      engines: input.engines ?? existing.engines,
      enabled: input.enabled ?? existing.enabled,
      nextRunAt,
      updatedAt: new Date(),
    })
    .where(eq(schedules.id, id))
    .returning();

  return row ? toRecord(row) : null;
}

export async function deleteSchedule(id: string, userId: string): Promise<boolean> {
  const [existing] = await db
    .select()
    .from(schedules)
    .where(and(eq(schedules.id, id), eq(schedules.userId, userId)));

  if (!existing) return false;

  await db.delete(schedules).where(eq(schedules.id, id));
  return true;
}

export async function getReadySchedules(): Promise<ScheduleRecord[]> {
  const now = new Date();
  const rows = await db
    .select()
    .from(schedules)
    .where(
      and(
        eq(schedules.enabled, true),
        lte(schedules.nextRunAt, now),
      ),
    );

  return rows.map(toRecord);
}

export async function markScheduleRun(id: string, cronExpression: string): Promise<void> {
  const now = new Date();
  const nextRunAt = computeNextRun(cronExpression, now);

  await db
    .update(schedules)
    .set({
      lastRunAt: now,
      nextRunAt,
      updatedAt: now,
    })
    .where(eq(schedules.id, id));
}
