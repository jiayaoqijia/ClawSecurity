import type { Command } from "commander";
import { scanTarget } from "@clawsec/scanner";
import type { ScanResult, SeverityLevel } from "@clawsec/shared";

const SEVERITY_COLORS: Record<SeverityLevel, string> = {
  critical: "\x1b[31m", // red
  high: "\x1b[33m",     // yellow
  medium: "\x1b[36m",   // cyan
  low: "\x1b[2m",       // dim
};

const RESET = "\x1b[0m";

function colorize(severity: SeverityLevel, text: string): string {
  const color = SEVERITY_COLORS[severity];
  return color ? `${color}${text}${RESET}` : text;
}

function formatTable(result: ScanResult, severityFilter?: SeverityLevel[]): void {
  const findings = severityFilter
    ? result.findings.filter((f) =>
        severityFilter.includes(f.severity as SeverityLevel),
      )
    : result.findings;

  if (findings.length === 0) {
    console.log("No findings.");
    return;
  }

  // Column widths
  const sevWidth = 10;
  const engineWidth = 14;
  const locationWidth = 40;

  const header = [
    "SEVERITY".padEnd(sevWidth),
    "ENGINE".padEnd(engineWidth),
    "LOCATION".padEnd(locationWidth),
    "TITLE",
  ].join("  ");

  const separator = "-".repeat(header.length);

  console.log(header);
  console.log(separator);

  for (const f of findings) {
    const sev = f.severity as SeverityLevel;
    const location = `${f.filePath}:${String(f.lineNumber)}`;
    const line = [
      colorize(sev, sev.toUpperCase().padEnd(sevWidth)),
      f.engine.padEnd(engineWidth),
      location.length > locationWidth
        ? location.slice(0, locationWidth - 3) + "..."
        : location.padEnd(locationWidth),
      f.title,
    ].join("  ");
    console.log(line);
  }

  console.log(separator);
}

function printSummary(result: ScanResult): void {
  const s = result.summary;
  console.log(
    `Found ${String(s.total)} findings: ` +
      `${colorize("critical", String(s.critical) + " critical")}, ` +
      `${colorize("high", String(s.high) + " high")}, ` +
      `${colorize("medium", String(s.medium) + " medium")}, ` +
      `${colorize("low", String(s.low) + " low")}`,
  );
}

export function registerScanCommand(program: Command): void {
  program
    .command("scan")
    .description("Scan a local directory for security vulnerabilities")
    .argument("<path>", "Path to the directory to scan")
    .option("--engines <list>", "Comma-separated list of engines to use")
    .option("--severity <list>", "Comma-separated severity levels to show")
    .option("--json", "Output raw JSON")
    .action(
      async (
        targetPath: string,
        opts: { engines?: string; severity?: string; json?: boolean },
      ) => {
        const engines = opts.engines
          ? opts.engines.split(",").map((e) => e.trim())
          : undefined;

        const result = await scanTarget(targetPath, { engines });

        if (opts.json) {
          console.log(JSON.stringify(result, null, 2));
        } else {
          const severityFilter = opts.severity
            ? (opts.severity.split(",").map((s) => s.trim().toLowerCase()) as SeverityLevel[])
            : undefined;

          formatTable(result, severityFilter);
          console.log();
          printSummary(result);
          console.log();
          console.log("\x1b[2mDISCLAIMER: Results are informational only. Review all findings independently. Use at your own risk.\x1b[0m");
        }

        // Exit code 1 if critical or high findings found
        if (result.summary.critical > 0 || result.summary.high > 0) {
          process.exitCode = 1;
        }
      },
    );
}
