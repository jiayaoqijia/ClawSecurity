import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execa } from "execa";
import { generateId } from "@clawsec/shared";
import type { EngineConfig, Finding, SeverityLevel } from "@clawsec/shared";
import type { ScanEngineDriver } from "../engine.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const BUNDLED_RULES_DIR = resolve(__dirname, "..", "rules");

interface SemgrepResult {
  check_id: string;
  path: string;
  start: { line: number };
  extra: {
    message: string;
    severity: string;
    metadata?: {
      owasp?: string[];
      cwe?: string[];
    };
  };
}

interface SemgrepOutput {
  results: SemgrepResult[];
}

const SEVERITY_MAP: Record<string, SeverityLevel> = {
  ERROR: "critical",
  WARNING: "high",
  INFO: "medium",
};

function mapSeverity(raw: string): SeverityLevel {
  return SEVERITY_MAP[raw.toUpperCase()] ?? "low";
}

export class SemgrepEngine implements ScanEngineDriver {
  readonly name = "semgrep";

  async scan(target: string, config?: EngineConfig): Promise<Finding[]> {
    if (config?.enabled === false) return [];

    const args = ["scan", "--json", "--config", "auto"];

    if (config?.rules && config.rules.length > 0) {
      // Replace --config auto with specific rule configs
      args.splice(args.indexOf("auto"), 1, ...config.rules);
    }

    // Append bundled or custom rules directory
    const rulesDir = config?.customRulesDir ?? BUNDLED_RULES_DIR;
    args.push("--config", rulesDir);

    args.push(target);

    try {
      const timeout = config?.timeout ?? 300_000;
      const result = await execa("semgrep", args, { timeout });
      const output = JSON.parse(result.stdout) as SemgrepOutput;
      return output.results.map((r) => mapResult(r));
    } catch (error: unknown) {
      if (isNotInstalled(error)) {
        console.warn("semgrep is not installed -- skipping");
        return [];
      }
      // Semgrep exits with code 1 when it finds issues; still produces valid JSON on stdout
      if (hasStdout(error)) {
        try {
          const output = JSON.parse(error.stdout) as SemgrepOutput;
          return output.results.map((r) => mapResult(r));
        } catch {
          // JSON parse failed, fall through
        }
      }
      throw error;
    }
  }
}

function mapResult(r: SemgrepResult): Finding {
  const severity = mapSeverity(r.extra.severity);
  const owasp = r.extra.metadata?.owasp;
  const cwe = r.extra.metadata?.cwe;
  return {
    id: generateId(),
    scanId: "",
    engine: "semgrep",
    ruleId: r.check_id,
    severity,
    filePath: r.path,
    lineNumber: r.start.line,
    title: r.check_id.split(".").pop() ?? r.check_id,
    description: r.extra.message,
    owaspCategory: owasp?.[0],
    cweId: cwe?.[0],
    fixAvailable: false,
    estimatedLoc: 0,
  };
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
