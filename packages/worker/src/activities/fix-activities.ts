import { readFile } from "node:fs/promises";
import { dirname } from "node:path";
import {
  generatePatch as genPatch,
  verifyPatch as verPatch,
  quoteFromDiff,
} from "@clawsec/fixer";
import type { PatchResult, VerifyResult, PriceQuote } from "@clawsec/fixer";
import type { Finding } from "@clawsec/shared";
import type { FixWorkflowInput } from "../types.js";

export interface FixActivities {
  readSourceFile(
    findingId: string,
    scanId: string,
    findingData?: FixWorkflowInput["finding"],
  ): Promise<{ finding: Finding; sourceCode: string; filePath: string }>;
  generatePatch(
    finding: Finding,
    sourceCode: string,
    filePath: string,
  ): Promise<PatchResult>;
  verifyPatch(
    patch: string,
    filePath: string,
    finding: Finding,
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
): Promise<{ finding: Finding; sourceCode: string; filePath: string }> {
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

  const sourceCode = finding.filePath
    ? await readFile(finding.filePath, "utf-8")
    : "";

  return { finding, sourceCode, filePath: finding.filePath };
}

/** Generate a security fix patch for a finding. */
export async function generatePatch(
  finding: Finding,
  sourceCode: string,
  filePath: string,
): Promise<PatchResult> {
  return genPatch(finding, sourceCode, filePath);
}

/** Verify a patch by applying it and re-scanning. */
export async function verifyPatch(
  patch: string,
  filePath: string,
  finding: Finding,
): Promise<VerifyResult> {
  const targetDir = dirname(filePath);
  return verPatch(patch, targetDir, finding);
}

/** Price a patch based on meaningful lines of code changed. */
export async function calculatePrice(patch: string): Promise<PriceQuote> {
  return quoteFromDiff(patch);
}
