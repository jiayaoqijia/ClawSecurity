import { Worker as BullWorker, type Job } from "bullmq";
import { startScanWorkflow, startFixWorkflow } from "@clawsec/worker";
import { createRedisConnection } from "./connection.js";

/**
 * BullMQ worker that consumes scan-jobs and forwards them to Temporal.
 * Each BullMQ job triggers a Temporal workflow via the worker client.
 */
export function createScanBridgeWorker(): BullWorker {
  return new BullWorker(
    "scan-jobs",
    async (job: Job<{ scanId: string; repoUrl: string }>) => {
      const { scanId, repoUrl } = job.data;
      const workflowId = await startScanWorkflow({ scanId, repoUrl });
      return { workflowId };
    },
    { connection: createRedisConnection(), concurrency: 5 },
  );
}

/**
 * BullMQ worker that consumes fix-jobs and forwards them to Temporal.
 */
export function createFixBridgeWorker(): BullWorker {
  return new BullWorker(
    "fix-jobs",
    async (job: Job<{ fixId: string; findingId: string; scanId: string }>) => {
      const { fixId, findingId, scanId } = job.data;
      const workflowId = await startFixWorkflow({ fixId, findingId, scanId });
      return { workflowId };
    },
    { connection: createRedisConnection(), concurrency: 3 },
  );
}

/** Start both bridge workers. Returns a cleanup function. */
export async function startBridgeWorkers(): Promise<() => Promise<void>> {
  const scanWorker = createScanBridgeWorker();
  const fixWorker = createFixBridgeWorker();

  console.log("Temporal bridge workers started (scan-jobs, fix-jobs)");

  return async () => {
    await scanWorker.close();
    await fixWorker.close();
  };
}
