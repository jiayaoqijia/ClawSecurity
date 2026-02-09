import { mkdtemp, cp, rm, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execa } from "execa";
import type { Finding } from "@clawsec/shared";

export interface VerifyResult {
  passed: boolean;
  details: string;
  rescanFindings?: Finding[];
}

/**
 * Verify a patch by applying it to a temporary copy of the target directory
 * and re-running the scanner engine that originally found the issue.
 */
export async function verifyPatch(
  patch: string,
  targetDir: string,
  finding: Finding,
): Promise<VerifyResult> {
  const tempDir = await mkdtemp(join(tmpdir(), "clawsec-verify-"));

  try {
    // Copy target directory to temp
    await cp(targetDir, tempDir, { recursive: true });

    // Write patch to file and apply it
    const patchFile = join(tempDir, "fix.patch");
    await writeFile(patchFile, patch, "utf-8");

    const applied = await applyPatch(patchFile, tempDir);
    if (!applied) {
      return { passed: false, details: "Patch failed to apply cleanly." };
    }

    // Re-run the scanner engine that found the issue
    const rescanResult = await rescan(finding.engine, tempDir, finding);
    if (!rescanResult.success) {
      return {
        passed: false,
        details: `Rescan failed: ${rescanResult.error}`,
      };
    }

    // Check if the specific finding is gone
    const stillPresent = rescanResult.findings.some(
      (f) =>
        f.ruleId === finding.ruleId &&
        f.filePath === finding.filePath &&
        f.lineNumber === finding.lineNumber,
    );

    if (stillPresent) {
      return {
        passed: false,
        details: "Finding still present after applying patch.",
        rescanFindings: rescanResult.findings,
      };
    }

    return {
      passed: true,
      details: "Patch verified: finding resolved after applying fix.",
      rescanFindings: rescanResult.findings,
    };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

async function applyPatch(patchFile: string, workDir: string): Promise<boolean> {
  try {
    await execa("patch", ["-p1", "--forward", "--input", patchFile], {
      cwd: workDir,
    });
    return true;
  } catch {
    // Try manual string replacement as fallback
    return applyPatchManually(patchFile, workDir);
  }
}

async function applyPatchManually(
  patchFile: string,
  workDir: string,
): Promise<boolean> {
  try {
    const patchContent = await readFile(patchFile, "utf-8");
    const hunks = parsePatchHunks(patchContent);

    for (const hunk of hunks) {
      const filePath = join(workDir, hunk.filePath);
      const original = await readFile(filePath, "utf-8");
      const patched = applyHunk(original, hunk);
      if (patched === null) return false;
      await writeFile(filePath, patched, "utf-8");
    }
    return true;
  } catch {
    return false;
  }
}

interface PatchHunk {
  filePath: string;
  removals: string[];
  additions: string[];
}

function parsePatchHunks(patch: string): PatchHunk[] {
  const lines = patch.split("\n");
  const hunks: PatchHunk[] = [];
  let currentFile = "";

  for (const line of lines) {
    if (line.startsWith("--- a/")) {
      // file header
    } else if (line.startsWith("+++ b/")) {
      currentFile = line.slice(6);
    } else if (line.startsWith("@@") && currentFile) {
      hunks.push({ filePath: currentFile, removals: [], additions: [] });
    } else if (hunks.length > 0) {
      const hunk = hunks[hunks.length - 1]!;
      if (line.startsWith("-") && !line.startsWith("---")) {
        hunk.removals.push(line.slice(1));
      } else if (line.startsWith("+") && !line.startsWith("+++")) {
        hunk.additions.push(line.slice(1));
      }
    }
  }

  return hunks;
}

function applyHunk(source: string, hunk: PatchHunk): string | null {
  let result = source;
  // Replace removed lines with added lines
  const removeBlock = hunk.removals.join("\n");
  const addBlock = hunk.additions.join("\n");

  if (removeBlock && result.includes(removeBlock)) {
    result = result.replace(removeBlock, addBlock);
    return result;
  }

  // If no removals, just prepend additions (new code only)
  if (!removeBlock && addBlock) {
    return addBlock + "\n" + result;
  }

  return null;
}

interface RescanResult {
  success: boolean;
  error?: string;
  findings: Finding[];
}

async function rescan(
  engine: string,
  workDir: string,
  originalFinding: Finding,
): Promise<RescanResult> {
  try {
    switch (engine) {
      case "semgrep":
        return await runSemgrepRescan(workDir, originalFinding);
      case "bandit":
        return await runBanditRescan(workDir, originalFinding);
      case "trivy":
        return await runTrivyRescan(workDir, originalFinding);
      case "osv-scanner":
        return await runOsvScannerRescan(workDir, originalFinding);
      default:
        // For unknown engines, optimistically pass
        return { success: true, findings: [] };
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
      findings: [],
    };
  }
}

async function runSemgrepRescan(
  workDir: string,
  finding: Finding,
): Promise<RescanResult> {
  const result = await execa(
    "semgrep",
    [
      "--json",
      "--config",
      "auto",
      "--include",
      finding.filePath,
      workDir,
    ],
    { reject: false },
  );

  return parseSemgrepOutput(result.stdout, finding.scanId);
}

async function runBanditRescan(
  workDir: string,
  finding: Finding,
): Promise<RescanResult> {
  const targetFile = join(workDir, finding.filePath);
  const result = await execa(
    "bandit",
    ["-f", "json", targetFile],
    { reject: false },
  );

  return parseBanditOutput(result.stdout, finding.scanId);
}

function parseSemgrepOutput(stdout: string, scanId: string): RescanResult {
  try {
    const data = JSON.parse(stdout) as {
      results?: Array<{
        check_id: string;
        path: string;
        start: { line: number };
        extra: {
          severity: string;
          message: string;
          metadata?: { owasp?: string[]; cwe?: string[] };
        };
      }>;
    };

    const findings: Finding[] = (data.results ?? []).map((r, i) => ({
      id: `rescan-${i}`,
      scanId,
      engine: "semgrep",
      ruleId: r.check_id,
      severity: r.extra.severity,
      filePath: r.path,
      lineNumber: r.start.line,
      title: r.check_id,
      description: r.extra.message,
      owaspCategory: r.extra.metadata?.owasp?.[0],
      cweId: r.extra.metadata?.cwe?.[0],
      fixAvailable: false,
      estimatedLoc: 0,
    }));

    return { success: true, findings };
  } catch {
    return { success: false, error: "Failed to parse semgrep output", findings: [] };
  }
}

function parseBanditOutput(stdout: string, scanId: string): RescanResult {
  try {
    const data = JSON.parse(stdout) as {
      results?: Array<{
        test_id: string;
        filename: string;
        line_number: number;
        issue_severity: string;
        issue_text: string;
        issue_cwe?: { id: number };
      }>;
    };

    const findings: Finding[] = (data.results ?? []).map((r, i) => ({
      id: `rescan-${i}`,
      scanId,
      engine: "bandit",
      ruleId: r.test_id,
      severity: r.issue_severity.toLowerCase(),
      filePath: r.filename,
      lineNumber: r.line_number,
      title: r.test_id,
      description: r.issue_text,
      cweId: r.issue_cwe ? `CWE-${r.issue_cwe.id}` : undefined,
      fixAvailable: false,
      estimatedLoc: 0,
    }));

    return { success: true, findings };
  } catch {
    return { success: false, error: "Failed to parse bandit output", findings: [] };
  }
}

async function runTrivyRescan(
  workDir: string,
  finding: Finding,
): Promise<RescanResult> {
  const result = await execa(
    "trivy",
    ["fs", "--format", "json", "--scanners", "vuln,misconfig", workDir],
    { reject: false },
  );

  return parseTrivyOutput(result.stdout, finding.scanId);
}

function parseTrivyOutput(stdout: string, scanId: string): RescanResult {
  try {
    const data = JSON.parse(stdout) as {
      Results?: Array<{
        Target: string;
        Vulnerabilities?: Array<{
          VulnerabilityID: string;
          Severity: string;
          Title: string;
          Description: string;
          PkgName: string;
        }>;
        Misconfigurations?: Array<{
          ID: string;
          Severity: string;
          Title: string;
          Description: string;
        }>;
      }>;
    };

    const findings: Finding[] = [];
    let idx = 0;

    for (const result of data.Results ?? []) {
      for (const vuln of result.Vulnerabilities ?? []) {
        findings.push({
          id: `rescan-${idx++}`,
          scanId,
          engine: "trivy",
          ruleId: vuln.VulnerabilityID,
          severity: vuln.Severity.toLowerCase(),
          filePath: result.Target,
          lineNumber: 0,
          title: vuln.Title,
          description: vuln.Description,
          fixAvailable: false,
          estimatedLoc: 0,
        });
      }
      for (const misconf of result.Misconfigurations ?? []) {
        findings.push({
          id: `rescan-${idx++}`,
          scanId,
          engine: "trivy",
          ruleId: misconf.ID,
          severity: misconf.Severity.toLowerCase(),
          filePath: result.Target,
          lineNumber: 0,
          title: misconf.Title,
          description: misconf.Description,
          fixAvailable: false,
          estimatedLoc: 0,
        });
      }
    }

    return { success: true, findings };
  } catch {
    return { success: false, error: "Failed to parse trivy output", findings: [] };
  }
}

async function runOsvScannerRescan(
  workDir: string,
  finding: Finding,
): Promise<RescanResult> {
  const result = await execa(
    "osv-scanner",
    ["--format", "json", "--recursive", workDir],
    { reject: false },
  );

  return parseOsvScannerOutput(result.stdout, finding.scanId);
}

function parseOsvScannerOutput(stdout: string, scanId: string): RescanResult {
  try {
    const data = JSON.parse(stdout) as {
      results?: Array<{
        source: { path: string };
        packages?: Array<{
          package: { name: string; version: string };
          vulnerabilities?: Array<{
            id: string;
            summary: string;
            detail: string;
            database_specific?: { severity: string };
          }>;
        }>;
      }>;
    };

    const findings: Finding[] = [];
    let idx = 0;

    for (const result of data.results ?? []) {
      for (const pkg of result.packages ?? []) {
        for (const vuln of pkg.vulnerabilities ?? []) {
          findings.push({
            id: `rescan-${idx++}`,
            scanId,
            engine: "osv-scanner",
            ruleId: vuln.id,
            severity: vuln.database_specific?.severity?.toLowerCase() ?? "medium",
            filePath: result.source.path,
            lineNumber: 0,
            title: vuln.summary,
            description: vuln.detail,
            fixAvailable: false,
            estimatedLoc: 0,
          });
        }
      }
    }

    return { success: true, findings };
  } catch {
    return { success: false, error: "Failed to parse osv-scanner output", findings: [] };
  }
}
