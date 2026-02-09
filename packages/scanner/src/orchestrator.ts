import { generateId, compareSeverity } from "@clawsec/shared";
import type { Finding, ScanResult, SeverityLevel, EngineConfig } from "@clawsec/shared";
import type { ScanEngineDriver } from "./engine.js";
import { SemgrepEngine } from "./engines/semgrep.js";
import { TrivyEngine } from "./engines/trivy.js";
import { OsvScannerEngine } from "./engines/osv-scanner.js";

const DEFAULT_ENGINES: ScanEngineDriver[] = [
  new SemgrepEngine(),
  new TrivyEngine(),
  new OsvScannerEngine(),
];

export interface OrchestratorOptions {
  engines?: string[];
  engineConfigs?: Record<string, EngineConfig>;
  scanId?: string;
  customRulesDir?: string;
}

/**
 * Run multiple scan engines in parallel against a target and merge results.
 */
export async function scanTarget(
  target: string,
  options?: OrchestratorOptions,
): Promise<ScanResult> {
  const scanId = options?.scanId ?? generateId();
  const selectedNames = options?.engines;

  const engines = selectedNames
    ? DEFAULT_ENGINES.filter((e) => selectedNames.includes(e.name))
    : DEFAULT_ENGINES;

  const results = await Promise.allSettled(
    engines.map((engine) => {
      let engineConfig = options?.engineConfigs?.[engine.name];
      // Pass customRulesDir through to Semgrep engine
      if (options?.customRulesDir && engine.name === "semgrep") {
        engineConfig = { ...engineConfig, enabled: engineConfig?.enabled ?? true, customRulesDir: options.customRulesDir };
      }
      return engine.scan(target, engineConfig);
    }),
  );

  const allFindings: Finding[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") {
      allFindings.push(...result.value);
    } else {
      console.warn("Engine failed:", result.reason);
    }
  }

  // Stamp scanId on all findings
  for (const f of allFindings) {
    f.scanId = scanId;
  }

  const deduped = deduplicateFindings(allFindings);
  const sorted = deduped.sort((a, b) =>
    compareSeverity(b.severity as SeverityLevel, a.severity as SeverityLevel),
  );

  return {
    scanId,
    target,
    timestamp: new Date().toISOString(),
    summary: buildSummary(sorted),
    findings: sorted,
  };
}

/**
 * Deduplicate findings: same filePath + lineNumber + similar title = merge, keeping highest severity.
 */
function deduplicateFindings(findings: Finding[]): Finding[] {
  const map = new Map<string, Finding>();

  for (const f of findings) {
    const key = `${f.filePath}:${f.lineNumber}:${normalizeTitle(f.title)}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, f);
    } else {
      // Keep the one with higher severity
      const cmp = compareSeverity(
        f.severity as SeverityLevel,
        existing.severity as SeverityLevel,
      );
      if (cmp > 0) {
        map.set(key, f);
      }
    }
  }

  return [...map.values()];
}

function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function buildSummary(
  findings: Finding[],
): ScanResult["summary"] {
  const summary = { critical: 0, high: 0, medium: 0, low: 0, total: 0 };
  for (const f of findings) {
    const sev = f.severity as SeverityLevel;
    if (sev in summary) {
      summary[sev]++;
    }
    summary.total++;
  }
  return summary;
}
