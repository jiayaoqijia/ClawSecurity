import {
  proxyActivities,
  defineQuery,
  setHandler,
} from "@temporalio/workflow";

import type { FixWorkflowInput, FixWorkflowResult } from "../types.js";
import type { FixActivities } from "../activities/fix-activities.js";

const {
  readSourceFile,
  generatePatch,
  verifyPatch,
  calculatePrice,
} = proxyActivities<FixActivities>({
  startToCloseTimeout: "15 minutes",
  retry: { maximumAttempts: 2 },
});

export const getFixProgress = defineQuery<string>("getFixProgress");

/**
 * Temporal workflow: generate and verify a security fix patch.
 * Retries verification once on failure, then fails the workflow.
 * Max execution time: 15 minutes.
 */
export async function fixWorkflow(
  input: FixWorkflowInput,
): Promise<FixWorkflowResult> {
  let progress = "starting";
  setHandler(getFixProgress, () => progress);

  try {
    // Step 1: Read the source file for the finding
    progress = "reading source";
    const { finding, sourceCode, filePath } = await readSourceFile(
      input.findingId,
      input.scanId,
      input.finding,
    );

    // Step 2: Generate patch
    progress = "generating patch";
    const patchResult = await generatePatch(finding, sourceCode, filePath);

    // Step 3: Verify patch (with one retry on failure)
    progress = "verifying patch";
    let verified = await verifyPatch(patchResult.patch, filePath, finding);

    if (!verified.passed) {
      progress = "retrying verification";
      verified = await verifyPatch(patchResult.patch, filePath, finding);
    }

    if (!verified.passed) {
      progress = "failed";
      return {
        fixId: input.fixId,
        status: "failed",
      };
    }

    // Step 4: Calculate price based on LOC
    progress = "pricing";
    const quote = await calculatePrice(patchResult.patch);

    progress = "completed";
    return {
      fixId: input.fixId,
      status: "completed",
      patch: patchResult.patch,
      locCount: quote.locCount,
      priceCents: quote.priceCents,
    };
  } catch {
    progress = "failed";
    return {
      fixId: input.fixId,
      status: "failed",
    };
  }
}
