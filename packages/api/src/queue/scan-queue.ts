import { Queue } from "bullmq";
import { createRedisConnection } from "./connection.js";

const scanQueue = new Queue("scan-jobs", { connection: createRedisConnection() });

export async function enqueueScan(scanId: string, repoUrl: string): Promise<void> {
  await scanQueue.add("scan", { scanId, repoUrl }, { jobId: scanId });
}
