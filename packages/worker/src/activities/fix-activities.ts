import { dirname } from "node:path";
import {
  generatePatch as genPatch,
  verifyPatch as verPatch,
  quoteFromDiff,
} from "@clawsec/fixer";
import type { PatchResult, VerifyResult, PriceQuote } from "@clawsec/fixer";
import type { Finding } from "@clawsec/shared";
import type { FixWorkflowInput } from "../types.js";
import { createSandboxProvider } from "../sandbox/index.js";
import type { SandboxProvider } from "../sandbox/index.js";
import { publishLog } from "../log-publisher.js";
import { incrementLoad, decrementLoad } from "../worker.js";

let _fixSandbox: SandboxProvider | null = null;

/** Get or create a sandbox provider for fix activities. */
async function getFixSandbox(): Promise<SandboxProvider> {
  if (!_fixSandbox) {
    _fixSandbox = await createSandboxProvider();
  }
  return _fixSandbox;
}

export interface FixActivities {
  readSourceFile(
    findingId: string,
    scanId: string,
    findingData?: FixWorkflowInput["finding"],
    jobId?: string,
  ): Promise<{ finding: Finding; sourceCode: string; filePath: string }>;
  generatePatch(
    finding: Finding,
    sourceCode: string,
    filePath: string,
    jobId?: string,
  ): Promise<PatchResult>;
  verifyPatch(
    patch: string,
    filePath: string,
    finding: Finding,
    jobId?: string,
  ): Promise<VerifyResult>;
  calculatePrice(patch: string): Promise<PriceQuote>;
}

/**
 * Read the source file referenced by a finding.
 * Accepts optional pre-fetched finding data from the workflow input.
 * When findingData is provided, it is used directly instead of a DB lookup.
 */
export async function readSourceFile(
  findingId: string,
  scanId: string,
  findingData?: FixWorkflowInput["finding"],
  jobId?: string,
): Promise<{ finding: Finding; sourceCode: string; filePath: string }> {
  incrementLoad();
  const finding: Finding = {
    id: findingId,
    scanId,
    engine: findingData?.engine ?? "semgrep",
    ruleId: findingData?.ruleId ?? "unknown",
    severity: findingData?.severity ?? "medium",
    filePath: findingData?.filePath ?? "",
    lineNumber: findingData?.lineNumber ?? 0,
    title: findingData?.title ?? "",
    description: findingData?.description ?? "",
    fixAvailable: findingData?.fixAvailable ?? false,
    estimatedLoc: findingData?.estimatedLoc ?? 0,
  };

  if (jobId) {
    publishLog(jobId, "readSourceFile", "info", `Reading source for finding ${findingId} at ${finding.filePath}`);
  }

  let sourceCode = "";
  if (finding.filePath) {
    const sandbox = await getFixSandbox();
    sourceCode = await sandbox.download(finding.filePath);
  }

  if (jobId) {
    publishLog(jobId, "readSourceFile", "info", `Source loaded (${sourceCode.length} bytes)`);
  }

  return { finding, sourceCode, filePath: finding.filePath };
}

/** Generate a security fix patch for a finding. */
export async function generatePatch(
  finding: Finding,
  sourceCode: string,
  filePath: string,
  jobId?: string,
): Promise<PatchResult> {
  if (jobId) {
    publishLog(jobId, "generatePatch", "info", `Generating patch for ${finding.ruleId} in ${filePath}`);
  }

  const result = await genPatch(finding, sourceCode, filePath);

  if (jobId) {
    publishLog(jobId, "generatePatch", "info", `Patch generated (${result.patch.length} bytes)`);
  }

  return result;
}

/** Verify a patch by applying it and re-scanning. */
export async function verifyPatch(
  patch: string,
  filePath: string,
  finding: Finding,
  jobId?: string,
): Promise<VerifyResult> {
  if (jobId) {
    publishLog(jobId, "verifyPatch", "info", `Verifying patch for ${finding.ruleId}`);
  }

  const targetDir = dirname(filePath);
  const result = await verPatch(patch, targetDir, finding);

  if (jobId) {
    publishLog(
      jobId,
      "verifyPatch",
      result.passed ? "info" : "warn",
      `Verification ${result.passed ? "passed" : "failed"}`,
    );
  }

  return result;
}

/** Price a patch based on meaningful lines of code changed. */
export async function calculatePrice(patch: string): Promise<PriceQuote> {
  const quote = await quoteFromDiff(patch);
  decrementLoad();
  return quote;
}
