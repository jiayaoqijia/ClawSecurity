import { eq, lt } from "drizzle-orm";
import { db } from "../db/index.js";
import { workers } from "../db/schema.js";

export interface WorkerRecord {
  id: string;
  name: string | null;
  status: string;
  lastHeartbeat: string | null;
  capacity: unknown;
  currentJobId: string | null;
}

function toRecord(row: typeof workers.$inferSelect): WorkerRecord {
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    lastHeartbeat: row.lastHeartbeat?.toISOString() ?? null,
    capacity: row.capacity,
    currentJobId: row.currentJobId,
  };
}

export async function registerWorker(
  name: string,
  capacity?: Record<string, unknown>,
): Promise<WorkerRecord> {
  const [row] = await db
    .insert(workers)
    .values({
      name,
      status: "idle",
      lastHeartbeat: new Date(),
      capacity: capacity ?? null,
    })
    .returning();

  return toRecord(row!);
}

export async function heartbeat(
  workerId: string,
  currentJobId?: string,
  metrics?: Record<string, unknown>,
): Promise<boolean> {
  const updates: Record<string, unknown> = {
    lastHeartbeat: new Date(),
  };
  if (currentJobId !== undefined) {
    updates["currentJobId"] = currentJobId;
  }
  if (metrics !== undefined) {
    updates["capacity"] = metrics;
  }

  const result = await db
    .update(workers)
    .set(updates)
    .where(eq(workers.id, workerId))
    .returning({ id: workers.id });

  return result.length > 0;
}

export async function listWorkers(): Promise<WorkerRecord[]> {
  const rows = await db.select().from(workers);
  return rows.map(toRecord);
}

export async function markStaleWorkers(
  thresholdMs: number = 90_000,
): Promise<number> {
  const cutoff = new Date(Date.now() - thresholdMs);

  const result = await db
    .update(workers)
    .set({ status: "offline" })
    .where(lt(workers.lastHeartbeat, cutoff))
    .returning({ id: workers.id });

  return result.length;
}
