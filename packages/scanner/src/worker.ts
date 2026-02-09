import { Worker } from "bullmq";
import { Redis } from "ioredis";
import { execa } from "execa";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scanTarget } from "./orchestrator.js";

interface ScanJobData {
  scanId: string;
  repoUrl: string;
  engines?: string[];
}

/**
 * Start a BullMQ worker that processes scan jobs.
 * Clones the target repo, runs the scanner orchestrator, and publishes progress/results via Redis pub/sub.
 */
export function startScanWorker(redisUrl: string): Worker<ScanJobData> {
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });

  const worker = new Worker<ScanJobData>(
    "scan-jobs",
    async (job) => {
      const { scanId, repoUrl, engines } = job.data;
      const publisher = new Redis(redisUrl, { maxRetriesPerRequest: null });
      const channel = `scan:${scanId}`;

      let workDir: string | undefined;
      try {
        await publisher.publish(
          channel,
          JSON.stringify({ type: "progress", status: "cloning", scanId }),
        );

        workDir = await mkdtemp(join(tmpdir(), "clawsec-scan-"));
        await execa("git", ["clone", "--depth", "1", repoUrl, workDir]);

        await publisher.publish(
          channel,
          JSON.stringify({ type: "progress", status: "scanning", scanId }),
        );

        const result = await scanTarget(workDir, { engines, scanId });

        await publisher.publish(
          channel,
          JSON.stringify({ type: "complete", scanId, result }),
        );

        return result;
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : String(error);
        await publisher.publish(
          channel,
          JSON.stringify({ type: "error", scanId, error: message }),
        );
        throw error;
      } finally {
        if (workDir) {
          await rm(workDir, { recursive: true, force: true }).catch(() => {});
        }
        await publisher.quit();
      }
    },
    { connection },
  );

  return worker;
}
