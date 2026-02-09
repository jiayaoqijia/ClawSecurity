import {
  proxyActivities,
  defineQuery,
  setHandler,
  sleep,
} from "@temporalio/workflow";

import type { ScanActivities } from "../activities/scan-activities.js";

const { cloneRepo, runScan, cleanupWorkDir } = proxyActivities<ScanActivities>(
  {
    startToCloseTimeout: "30 minutes",
    retry: { maximumAttempts: 2 },
  },
);

export interface ScheduledScanInput {
  scheduleId: string;
  repoUrl: string;
  engines: string[];
}

export interface ScheduledScanResult {
  scheduleId: string;
  findingsCount: number;
  status: "completed" | "failed";
  duration: number;
}

export const getScheduledScanProgress = defineQuery<string>("getScheduledScanProgress");

/**
 * Temporal workflow: execute a scheduled scan for a repo.
 * Clones the repo, runs engines, cleans up. Similar to scanWorkflow but
 * keyed on scheduleId rather than scanId.
 */
export async function scheduledScanWorkflow(
  input: ScheduledScanInput,
): Promise<ScheduledScanResult> {
  let progress = "starting";
  setHandler(getScheduledScanProgress, () => progress);

  const startTime = Date.now();
  const workDir = `/tmp/clawsec-scheduled-${input.scheduleId}-${Date.now()}`;

  try {
    progress = "cloning";
    await cloneRepo(input.repoUrl, workDir);

    progress = "scanning";
    const result = await runScan(workDir, input.engines);

    progress = "completed";
    return {
      scheduleId: input.scheduleId,
      findingsCount: result.findings.length,
      status: "completed",
      duration: Date.now() - startTime,
    };
  } catch {
    progress = "failed";
    return {
      scheduleId: input.scheduleId,
      findingsCount: 0,
      status: "failed",
      duration: Date.now() - startTime,
    };
  } finally {
    progress = "cleaning up";
    try {
      await cleanupWorkDir(workDir);
    } catch {
      // Cleanup failure is non-fatal
    }
    await sleep("1 second");
  }
}
