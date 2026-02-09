import {
  proxyActivities,
  defineQuery,
  setHandler,
  sleep,
} from "@temporalio/workflow";

import type { ScanWorkflowInput, ScanWorkflowResult } from "../types.js";
import type { ScanActivities } from "../activities/scan-activities.js";

const { cloneRepo, runScan, cleanupWorkDir } = proxyActivities<ScanActivities>(
  {
    startToCloseTimeout: "30 minutes",
    retry: { maximumAttempts: 2 },
  },
);

export const getProgress = defineQuery<string>("getProgress");

/**
 * Temporal workflow: clone a repo, run security scanners, return results.
 * Max execution time: 30 minutes.
 */
export async function scanWorkflow(
  input: ScanWorkflowInput,
): Promise<ScanWorkflowResult> {
  let progress = "starting";
  setHandler(getProgress, () => progress);

  const startTime = Date.now();
  const workDir = `/tmp/clawsec-scan-${input.scanId}`;

  try {
    // Step 1: Clone the repository
    progress = "cloning";
    await cloneRepo(input.repoUrl, workDir);

    // Step 2: Run security scanners
    progress = "scanning";
    const result = await runScan(workDir, input.engines);

    progress = "completed";
    return {
      scanId: input.scanId,
      findingsCount: result.findings.length,
      status: "completed",
      duration: Date.now() - startTime,
    };
  } catch (err) {
    progress = "failed";
    return {
      scanId: input.scanId,
      findingsCount: 0,
      status: "failed",
      duration: Date.now() - startTime,
    };
  } finally {
    // Step 3: Cleanup work directory (best-effort)
    progress = "cleaning up";
    try {
      await cleanupWorkDir(workDir);
    } catch {
      // Cleanup failure is non-fatal
    }
    // Allow a brief moment for cleanup to propagate
    await sleep("1 second");
  }
}
