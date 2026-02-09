import { execa } from "execa";
import { generateId } from "@clawsec/shared";
import type { EngineConfig, Finding, SeverityLevel } from "@clawsec/shared";
import type { ScanEngineDriver } from "../engine.js";

interface OsvVulnerability {
  id: string;
  summary?: string;
  details?: string;
  database_specific?: {
    severity?: string;
  };
}

interface OsvPackageInfo {
  package: {
    name: string;
    version: string;
    ecosystem: string;
  };
  vulnerabilities: OsvVulnerability[];
}

interface OsvResultEntry {
  source: { path: string };
  packages: OsvPackageInfo[];
}

interface OsvOutput {
  results?: OsvResultEntry[];
}

function mapSeverity(raw: string | undefined): SeverityLevel {
  if (!raw) return "medium";
  const upper = raw.toUpperCase();
  if (upper === "CRITICAL") return "critical";
  if (upper === "HIGH") return "high";
  if (upper === "MODERATE" || upper === "MEDIUM") return "medium";
  return "low";
}

export class OsvScannerEngine implements ScanEngineDriver {
  readonly name = "osv-scanner";

  async scan(target: string, config?: EngineConfig): Promise<Finding[]> {
    if (config?.enabled === false) return [];

    const args = ["--format", "json", "--recursive", target];

    try {
      const timeout = config?.timeout ?? 300_000;
      const result = await execa("osv-scanner", args, { timeout });
      const output = JSON.parse(result.stdout) as OsvOutput;
      return parseResults(output);
    } catch (error: unknown) {
      if (isNotInstalled(error)) {
        console.warn("osv-scanner is not installed -- skipping");
        return [];
      }
      // osv-scanner exits with code 1 when vulnerabilities are found
      if (hasStdout(error)) {
        try {
          const output = JSON.parse(error.stdout) as OsvOutput;
          return parseResults(output);
        } catch {
          // fall through
        }
      }
      throw error;
    }
  }
}

function parseResults(output: OsvOutput): Finding[] {
  const findings: Finding[] = [];
  if (!output.results) return findings;

  for (const entry of output.results) {
    for (const pkg of entry.packages) {
      for (const vuln of pkg.vulnerabilities) {
        findings.push({
          id: generateId(),
          scanId: "",
          engine: "osv-scanner",
          ruleId: vuln.id,
          severity: mapSeverity(vuln.database_specific?.severity),
          filePath: entry.source.path,
          lineNumber: 0,
          title: vuln.summary ?? vuln.id,
          description:
            vuln.details ??
            `Vulnerable package: ${pkg.package.name}@${pkg.package.version}`,
          fixAvailable: false,
          estimatedLoc: 0,
        });
      }
    }
  }

  return findings;
}

function isNotInstalled(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = (error as Record<string, unknown>).code;
  const message = (error as Record<string, unknown>).message;
  return (
    code === "ENOENT" ||
    (typeof message === "string" && message.includes("ENOENT"))
  );
}

function hasStdout(error: unknown): error is { stdout: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "stdout" in error &&
    typeof (error as Record<string, unknown>).stdout === "string"
  );
}
