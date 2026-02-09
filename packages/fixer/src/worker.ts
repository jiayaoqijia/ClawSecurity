import { Worker, type Job } from "bullmq";
import { Redis } from "ioredis";
import { createFix } from "./service.js";
import type { Finding } from "@clawsec/shared";

export interface FixJobData {
  fixId: string;
  findingId: string;
  filePath: string;
  sourceCode: string;
  finding: Finding;
  targetDir?: string;
}

const QUEUE_NAME = "fix-jobs";
const RESULTS_CHANNEL = "fix-results";

/**
 * Start a BullMQ worker that processes fix jobs.
 *
 * Listens on the "fix-jobs" queue and publishes results
 * to the "fix-results" Redis pub/sub channel.
 */
export function startFixWorker(redisUrl: string): Worker<FixJobData> {
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
  const publisher = new Redis(redisUrl);

  const worker = new Worker<FixJobData>(
    QUEUE_NAME,
    async (job: Job<FixJobData>) => {
      const { finding, sourceCode, targetDir } = job.data;

      const result = await createFix(finding, sourceCode, targetDir);

      // Publish result via Redis pub/sub
      await publisher.publish(
        RESULTS_CHANNEL,
        JSON.stringify({
          ...result,
          fixId: job.data.fixId,
          findingId: job.data.findingId,
        }),
      );

      return result;
    },
    { connection },
  );

  worker.on("failed", (job, err) => {
    const jobId = job?.id ?? "unknown";
    console.error(`Fix job ${jobId} failed:`, err.message);
  });

  return worker;
}
