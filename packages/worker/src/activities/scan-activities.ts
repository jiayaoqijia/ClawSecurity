import { rm } from "node:fs/promises";
import { execa } from "execa";
import { scanTarget } from "@clawsec/scanner";
import type { ScanResult } from "@clawsec/shared";

export interface ScanActivities {
  cloneRepo(repoUrl: string, workDir: string): Promise<void>;
  runScan(workDir: string, engines?: string[]): Promise<ScanResult>;
  cleanupWorkDir(workDir: string): Promise<void>;
}

/** Shallow-clone a repository into the given work directory. */
export async function cloneRepo(
  repoUrl: string,
  workDir: string,
): Promise<void> {
  await execa("git", ["clone", "--depth", "1", repoUrl, workDir]);
}

/** Run security scanners against the cloned repo directory. */
export async function runScan(
  workDir: string,
  engines?: string[],
): Promise<ScanResult> {
  return scanTarget(workDir, { engines });
}

/** Remove the temporary work directory after scanning. */
export async function cleanupWorkDir(workDir: string): Promise<void> {
  await rm(workDir, { recursive: true, force: true });
}
