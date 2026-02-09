import { generateId } from "@clawsec/shared";
import type { Finding } from "@clawsec/shared";
import { generatePatch } from "./patch/generator.js";
import { verifyPatch } from "./verify/verifier.js";
import { quoteFromDiff } from "./pricing/loc-counter.js";
import { redactPatch } from "./preview/redactor.js";

export interface FixResult {
  fixId: string;
  patch: string;
  redactedPatch: string;
  locCount: number;
  priceCents: number;
  verified: boolean;
  confidence: "high" | "medium" | "low";
}

/**
 * Orchestrate the full fix pipeline:
 * 1. Generate a patch for the finding
 * 2. Verify the patch (if targetDir provided)
 * 3. Price it based on meaningful LOC
 * 4. Return result with redacted preview
 */
export async function createFix(
  finding: Finding,
  sourceCode: string,
  targetDir?: string,
): Promise<FixResult> {
  const fixId = generateId();

  // Step 1: Generate patch
  const patchResult = await generatePatch(
    finding,
    sourceCode,
    finding.filePath,
  );

  // Step 2: Verify patch (if target directory provided)
  let verified = false;
  if (targetDir && patchResult.patch) {
    const verifyResult = await verifyPatch(
      patchResult.patch,
      targetDir,
      finding,
    );
    verified = verifyResult.passed;
  }

  // Step 3: Price based on LOC
  const quote = quoteFromDiff(patchResult.patch);

  // Step 4: Redact for preview
  const redacted = redactPatch(patchResult.patch);

  return {
    fixId,
    patch: patchResult.patch,
    redactedPatch: redacted,
    locCount: quote.locCount,
    priceCents: quote.priceCents,
    verified,
    confidence: patchResult.confidence,
  };
}
