import { Queue } from "bullmq";
import { createRedisConnection } from "./connection.js";

const fixQueue = new Queue("fix-jobs", { connection: createRedisConnection() });

export async function enqueueFix(fixId: string, findingId: string): Promise<void> {
  await fixQueue.add("fix", { fixId, findingId }, { jobId: fixId });
}
