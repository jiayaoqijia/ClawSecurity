import { describe, bench } from "vitest";

/**
 * Benchmarks for the scan pipeline hot paths.
 * Run with: pnpm --filter @clawsec/api exec vitest bench
 */

// Inline helper mimicking the queue message shape
function createScanJob(id: number) {
  return {
    id: `scan-${id}`,
    repoUrl: `https://github.com/test/repo-${id}`,
    engines: ["semgrep", "trivy", "osv-scanner"],
    status: "pending" as const,
    createdAt: new Date().toISOString(),
  };
}

describe("scan queue processing", () => {
  bench("create scan job objects", () => {
    for (let i = 0; i < 1000; i++) {
      createScanJob(i);
    }
  });

  bench("JSON serialize/deserialize scan jobs", () => {
    const jobs = Array.from({ length: 100 }, (_, i) => createScanJob(i));
    const serialized = JSON.stringify(jobs);
    JSON.parse(serialized);
  });
});

describe("finding deduplication", () => {
  const findings = Array.from({ length: 500 }, (_, i) => ({
    id: `f-${i}`,
    scanId: "scan-1",
    engine: i % 3 === 0 ? "semgrep" : i % 3 === 1 ? "trivy" : "osv-scanner",
    ruleId: `rule-${i % 20}`,
    severity: (["critical", "high", "medium", "low"] as const)[i % 4]!,
    filePath: `src/module-${i % 10}/file-${i % 50}.ts`,
    lineNumber: (i * 7) % 300 + 1,
    title: `Finding title ${i % 20}`,
    description: `Description for finding ${i}`,
  }));

  function deduplicateFindings(
    items: typeof findings,
  ): typeof findings {
    const map = new Map<string, (typeof findings)[0]>();
    for (const f of items) {
      const key = `${f.filePath}:${f.lineNumber}:${f.title.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
      if (!map.has(key)) {
        map.set(key, f);
      }
    }
    return [...map.values()];
  }

  bench("deduplicate 500 findings", () => {
    deduplicateFindings(findings);
  });

  bench("deduplicate 100 findings with high overlap", () => {
    const overlapping = Array.from({ length: 100 }, (_, i) => ({
      ...findings[i % 10]!,
      id: `dup-${i}`,
    }));
    deduplicateFindings(overlapping);
  });
});

describe("report generation", () => {
  const findings = Array.from({ length: 200 }, (_, i) => ({
    severity: (["critical", "high", "medium", "low"] as const)[i % 4]!,
    engine: "semgrep",
  }));

  function buildSummary(items: typeof findings) {
    const summary = { critical: 0, high: 0, medium: 0, low: 0, total: 0 };
    for (const f of items) {
      const sev = f.severity;
      if (sev && sev in summary) {
        const rec = summary as Record<string, number>;
        rec[sev] = (rec[sev] ?? 0) + 1;
      }
      summary.total++;
    }
    return summary;
  }

  bench("build summary from 200 findings", () => {
    buildSummary(findings);
  });

  bench("group findings by severity", () => {
    const grouped: Record<string, typeof findings> = {};
    for (const f of findings) {
      (grouped[f.severity] ??= []).push(f);
    }
  });

  bench("sort findings by severity priority", () => {
    const severityOrder: Record<string, number> = {
      critical: 4,
      high: 3,
      medium: 2,
      low: 1,
    };
    [...findings].sort(
      (a, b) => (severityOrder[b.severity] ?? 0) - (severityOrder[a.severity] ?? 0),
    );
  });
});
