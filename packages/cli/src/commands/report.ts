import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Command } from "commander";
import { scanTarget } from "@clawsec/scanner";
import type { ScanResult, SeverityLevel } from "@clawsec/shared";

function generateMarkdownReport(result: ScanResult): string {
  const lines: string[] = [];

  lines.push("# ClawSecurity Report");
  lines.push("");
  lines.push(`**Target:** ${result.target}`);
  lines.push(`**Scan ID:** ${result.scanId}`);
  lines.push(`**Date:** ${result.timestamp}`);
  lines.push("");

  // Summary
  lines.push("## Summary");
  lines.push("");
  lines.push(`| Severity | Count |`);
  lines.push(`| -------- | ----- |`);
  lines.push(`| Critical | ${String(result.summary.critical)} |`);
  lines.push(`| High     | ${String(result.summary.high)} |`);
  lines.push(`| Medium   | ${String(result.summary.medium)} |`);
  lines.push(`| Low      | ${String(result.summary.low)} |`);
  lines.push(`| **Total**| **${String(result.summary.total)}** |`);
  lines.push("");

  // Findings by severity
  const severities: SeverityLevel[] = ["critical", "high", "medium", "low"];
  for (const sev of severities) {
    const findings = result.findings.filter((f) => f.severity === sev);
    if (findings.length === 0) continue;

    lines.push(`## ${sev.charAt(0).toUpperCase() + sev.slice(1)} Findings`);
    lines.push("");

    for (const f of findings) {
      lines.push(`### ${f.title}`);
      lines.push("");
      lines.push(`- **Rule:** ${f.ruleId}`);
      lines.push(`- **Engine:** ${f.engine}`);
      lines.push(`- **File:** \`${f.filePath}:${String(f.lineNumber)}\``);
      lines.push(`- **Fix Available:** ${f.fixAvailable ? "Yes" : "No"}`);
      if (f.cweId) {
        lines.push(`- **CWE:** ${f.cweId}`);
      }
      if (f.owaspCategory) {
        lines.push(`- **OWASP:** ${f.owaspCategory}`);
      }
      lines.push("");
      lines.push(f.description);
      lines.push("");
    }
  }

  // OWASP mapping
  const owaspFindings = result.findings.filter((f) => f.owaspCategory);
  if (owaspFindings.length > 0) {
    lines.push("## OWASP Mapping");
    lines.push("");

    const grouped = groupBy(owaspFindings, (f) => f.owaspCategory ?? "Unknown");
    for (const [category, findings] of Object.entries(grouped)) {
      lines.push(`### ${category}`);
      lines.push("");
      for (const f of findings) {
        lines.push(`- ${f.title} (\`${f.filePath}:${String(f.lineNumber)}\`) — ${f.severity}`);
      }
      lines.push("");
    }
  }

  return lines.join("\n");
}

function groupBy<T>(items: T[], keyFn: (item: T) => string): Record<string, T[]> {
  const result: Record<string, T[]> = {};
  for (const item of items) {
    const key = keyFn(item);
    if (!result[key]) {
      result[key] = [];
    }
    result[key].push(item);
  }
  return result;
}

export function registerReportCommand(program: Command): void {
  program
    .command("report")
    .description("Generate a markdown security report")
    .argument("<path>", "Path to the directory to scan")
    .option("--engines <list>", "Comma-separated list of engines to use")
    .option("--output <file>", "Write report to file (default: stdout)")
    .action(
      async (
        targetPath: string,
        opts: { engines?: string; output?: string },
      ) => {
        const engines = opts.engines
          ? opts.engines.split(",").map((e) => e.trim())
          : undefined;

        const result = await scanTarget(targetPath, { engines });
        const markdown = generateMarkdownReport(result);

        if (opts.output) {
          const outPath = resolve(opts.output);
          await writeFile(outPath, markdown, "utf-8");
          console.log(`Report written to ${outPath}`);
        } else {
          console.log(markdown);
        }
      },
    );
}
