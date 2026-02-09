import { execa } from "execa";
import { generateId } from "@clawsec/shared";
import type { EngineConfig, Finding, SeverityLevel } from "@clawsec/shared";
import type { ScanEngineDriver } from "../engine.js";

interface TrivyVulnerability {
  VulnerabilityID: string;
  PkgName: string;
  InstalledVersion: string;
  FixedVersion?: string;
  Severity: string;
  Title?: string;
  Description?: string;
}

interface TrivyMisconfiguration {
  ID: string;
  Title: string;
  Description: string;
  Severity: string;
  Resolution?: string;
}

interface TrivyResultEntry {
  Target: string;
  Vulnerabilities?: TrivyVulnerability[];
  Misconfigurations?: TrivyMisconfiguration[];
}

interface TrivyOutput {
  Results?: TrivyResultEntry[];
}

const SEVERITY_MAP: Record<string, SeverityLevel> = {
  CRITICAL: "critical",
  HIGH: "high",
  MEDIUM: "medium",
  LOW: "low",
};

function mapSeverity(raw: string): SeverityLevel {
  return SEVERITY_MAP[raw.toUpperCase()] ?? "low";
}

export class TrivyEngine implements ScanEngineDriver {
  readonly name = "trivy";

  async scan(target: string, config?: EngineConfig): Promise<Finding[]> {
    if (config?.enabled === false) return [];

    const args = ["fs", "--format", "json", "--scanners", "vuln,misconfig", target];

    try {
      const timeout = config?.timeout ?? 300_000;
      const result = await execa("trivy", args, { timeout });
      const output = JSON.parse(result.stdout) as TrivyOutput;
      return parseResults(output);
    } catch (error: unknown) {
      if (isNotInstalled(error)) {
        console.warn("trivy is not installed -- skipping");
        return [];
      }
      // Trivy may exit non-zero but still produce valid JSON
      if (hasStdout(error)) {
        try {
          const output = JSON.parse(error.stdout) as TrivyOutput;
          return parseResults(output);
        } catch {
          // fall through
        }
      }
      throw error;
    }
  }
}

function parseResults(output: TrivyOutput): Finding[] {
  const findings: Finding[] = [];
  if (!output.Results) return findings;

  for (const entry of output.Results) {
    if (entry.Vulnerabilities) {
      for (const vuln of entry.Vulnerabilities) {
        findings.push({
          id: generateId(),
          scanId: "",
          engine: "trivy",
          ruleId: vuln.VulnerabilityID,
          severity: mapSeverity(vuln.Severity),
          filePath: entry.Target,
          lineNumber: 0,
          title: vuln.Title ?? vuln.VulnerabilityID,
          description:
            vuln.Description ??
            `${vuln.PkgName}@${vuln.InstalledVersion} -> ${vuln.FixedVersion ?? "no fix"}`,
          fixAvailable: !!vuln.FixedVersion,
          estimatedLoc: 0,
        });
      }
    }

    if (entry.Misconfigurations) {
      for (const mc of entry.Misconfigurations) {
        findings.push({
          id: generateId(),
          scanId: "",
          engine: "trivy",
          ruleId: mc.ID,
          severity: mapSeverity(mc.Severity),
          filePath: entry.Target,
          lineNumber: 0,
          title: mc.Title,
          description: mc.Description,
          fixAvailable: !!mc.Resolution,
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
