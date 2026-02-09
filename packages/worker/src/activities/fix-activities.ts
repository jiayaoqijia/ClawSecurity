import { readFile } from "node:fs/promises";
import { dirname } from "node:path";
import {
  generatePatch as genPatch,
  verifyPatch as verPatch,
  quoteFromDiff,
} from "@clawsec/fixer";
import type { PatchResult, VerifyResult, PriceQuote } from "@clawsec/fixer";
import type { Finding } from "@clawsec/shared";

export interface FixActivities {
  readSourceFile(
    findingId: string,
    scanId: string,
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
 * In a full deployment this would fetch finding metadata from the database;
 * here we construct a minimal finding and read the file from disk.
 */
export async function readSourceFile(
  findingId: string,
  scanId: string,
): Promise<{ finding: Finding; sourceCode: string; filePath: string }> {
  // In production, fetch the finding from the DB/API by findingId + scanId.
  // For the worker runtime, we expect the finding data to be passed via
  // Temporal workflow input or fetched via an API call.
  // This stub creates a minimal finding for now.
  const finding: Finding = {
    id: findingId,
    scanId,
    engine: "semgrep",
    ruleId: "unknown",
    severity: "medium",
    filePath: "",
    lineNumber: 0,
    title: "",
    description: "",
    fixAvailable: false,
    estimatedLoc: 0,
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
