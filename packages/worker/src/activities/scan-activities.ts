import { rm } from "node:fs/promises";
import { scanTarget } from "@clawsec/scanner";
import type { ScanResult } from "@clawsec/shared";
import { createSandboxProvider } from "../sandbox/index.js";
import type { SandboxProvider } from "../sandbox/index.js";
import { publishLog } from "../log-publisher.js";
import { incrementLoad, decrementLoad } from "../worker.js";

export interface ScanActivities {
  cloneRepo(repoUrl: string, workDir: string, jobId?: string): Promise<void>;
  runScan(workDir: string, engines?: string[], jobId?: string): Promise<ScanResult>;
  cleanupWorkDir(workDir: string): Promise<void>;
}

let _sandbox: SandboxProvider | null = null;

/** Get or create the shared sandbox provider for scan activities. */
async function getSandbox(): Promise<SandboxProvider> {
  if (!_sandbox) {
    _sandbox = await createSandboxProvider();
  }
  return _sandbox;
}

/** Shallow-clone a repository into the given work directory. */
export async function cloneRepo(
  repoUrl: string,
  workDir: string,
  jobId?: string,
): Promise<void> {
  incrementLoad();
  if (jobId) {
    publishLog(jobId, "cloneRepo", "info", `Cloning ${repoUrl} into ${workDir}`);
  }

  const sandbox = await getSandbox();
  await sandbox.exec("git", ["clone", "--depth", "1", repoUrl, workDir]);

  if (jobId) {
    publishLog(jobId, "cloneRepo", "info", "Clone completed");
  }
}

/** Run security scanners against the cloned repo directory. */
export async function runScan(
  workDir: string,
  engines?: string[],
  jobId?: string,
): Promise<ScanResult> {
  if (jobId) {
    publishLog(jobId, "runScan", "info", `Starting scan in ${workDir}${engines ? ` with engines: ${engines.join(", ")}` : ""}`);
  }

  const result = await scanTarget(workDir, { engines });

  if (jobId) {
    publishLog(
      jobId,
      "runScan",
      "info",
      `Scan complete: ${result.findings.length} finding(s)`,
    );
  }

  return result;
}

/** Remove the temporary work directory and destroy the sandbox. */
export async function cleanupWorkDir(workDir: string): Promise<void> {
  if (_sandbox) {
    await _sandbox.destroy();
    _sandbox = null;
  }
  await rm(workDir, { recursive: true, force: true });
  decrementLoad();
}
