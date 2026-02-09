import { eq, sql, lt } from "drizzle-orm";
import { Queue } from "bullmq";
import { db } from "../db/index.js";
import { workers, scans } from "../db/schema.js";
import { createRedisConnection } from "../queue/connection.js";

export interface PoolStatus {
  activeWorkers: number;
  totalWorkers: number;
  queueDepth: number;
  avgScanTimeMs: number;
  utilization: number;
}

export interface WorkerCapacity {
  maxConcurrentJobs?: number;
  currentJobs?: number;
  maxMemoryMb?: number;
  engines?: string[];
}

export async function getPoolStatus(): Promise<PoolStatus> {
  const [counts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      active: sql<number>`count(*) filter (where ${workers.status} in ('scanning', 'fixing', 'busy'))::int`,
    })
    .from(workers);

  const totalWorkers = counts?.total ?? 0;
  const activeWorkers = counts?.active ?? 0;

  const queueDepth = await getQueueDepth();

  // Average scan duration from completed scans (last 100)
  const [avgRow] = await db
    .select({
      avgMs: sql<number>`coalesce(avg(extract(epoch from (${scans.updatedAt} - ${scans.createdAt})) * 1000), 0)::int`,
    })
    .from(scans)
    .where(eq(scans.status, "completed"))
    .limit(100);

  const avgScanTimeMs = avgRow?.avgMs ?? 0;
  const utilization = totalWorkers > 0 ? activeWorkers / totalWorkers : 0;

  return { activeWorkers, totalWorkers, queueDepth, avgScanTimeMs, utilization };
}

export async function getWorkerCapacity(workerId: string): Promise<WorkerCapacity> {
  const [row] = await db
    .select({ capacity: workers.capacity })
    .from(workers)
    .where(eq(workers.id, workerId));

  if (!row?.capacity) return {};
  return row.capacity as WorkerCapacity;
}

export async function canAcceptJob(workerId: string): Promise<boolean> {
  const cap = await getWorkerCapacity(workerId);
  const maxJobs = cap.maxConcurrentJobs ?? 1;
  const currentJobs = cap.currentJobs ?? 0;
  return currentJobs < maxJobs;
}

export async function markStaleWorkers(thresholdMs = 90000): Promise<number> {
  const cutoff = new Date(Date.now() - thresholdMs);

  const result = await db
    .update(workers)
    .set({ status: "offline" })
    .where(lt(workers.lastHeartbeat, cutoff))
    .returning({ id: workers.id });

  return result.length;
}

export async function getQueueDepth(): Promise<number> {
  const connection = createRedisConnection();
  try {
    const scanQueue = new Queue("scan-jobs", { connection });
    const fixQueue = new Queue("fix-jobs", { connection });

    const [scanCounts, fixCounts] = await Promise.all([
      scanQueue.getJobCounts("waiting", "delayed"),
      fixQueue.getJobCounts("waiting", "delayed"),
    ]);

    await Promise.all([scanQueue.close(), fixQueue.close()]);

    return (
      (scanCounts.waiting ?? 0) +
      (scanCounts.delayed ?? 0) +
      (fixCounts.waiting ?? 0) +
      (fixCounts.delayed ?? 0)
    );
  } finally {
    connection.disconnect();
  }
}
