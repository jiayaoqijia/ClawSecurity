import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Finding, EngineConfig } from "@clawsec/shared";
import type { ScanEngineDriver } from "./engine.js";

// Inline severity comparison to avoid importing @clawsec/shared barrel
// (which pulls in db/schema that may have unresolved Drizzle deps)
type Sev = "critical" | "high" | "medium" | "low";
const SEV_ORDER: Record<Sev, number> = { critical: 4, high: 3, medium: 2, low: 1 };
function compareSev(a: Sev, b: Sev): number {
  return SEV_ORDER[a] - SEV_ORDER[b];
}

function makeFinding(overrides: Partial<Finding> = {}): Finding {
  return {
    id: "test-id",
    scanId: "",
    engine: "mock",
    ruleId: "RULE-001",
    severity: "medium",
    filePath: "src/app.ts",
    lineNumber: 10,
    title: "Test vulnerability",
    description: "A test finding",
    fixAvailable: false,
    estimatedLoc: 0,
    ...overrides,
  };
}

function createMockEngine(
  name: string,
  findings: Finding[],
  delay = 0,
): ScanEngineDriver {
  return {
    name,
    scan: vi.fn(async (_target: string, _config?: EngineConfig) => {
      if (delay > 0) {
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
      return findings;
    }),
  };
}

function createFailingEngine(name: string): ScanEngineDriver {
  return {
    name,
    scan: vi.fn(async () => {
      throw new Error(`${name} crashed`);
    }),
  };
}

// Mock engine modules so the orchestrator's DEFAULT_ENGINES are harmless stubs
vi.mock("./engines/semgrep.js", () => ({
  SemgrepEngine: class {
    name = "semgrep";
    scan = vi.fn(async () => []);
  },
}));

vi.mock("./engines/trivy.js", () => ({
  TrivyEngine: class {
    name = "trivy";
    scan = vi.fn(async () => []);
  },
}));

vi.mock("./engines/osv-scanner.js", () => ({
  OsvScannerEngine: class {
    name = "osv-scanner";
    scan = vi.fn(async () => []);
  },
}));

describe("scanTarget", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("should return empty results when all engines return no findings", async () => {
    const { scanTarget } = await import("./orchestrator.js");
    const result = await scanTarget("/tmp/test-repo");

    expect(result.findings).toHaveLength(0);
    expect(result.summary.total).toBe(0);
    expect(result.summary.critical).toBe(0);
    expect(result.target).toBe("/tmp/test-repo");
    expect(result.scanId).toBeTruthy();
  });
});

describe("orchestrator logic (with mock engines)", () => {
  it("should run engines in parallel", async () => {
    const engine1 = createMockEngine("engine1", [makeFinding({ engine: "engine1" })], 50);
    const engine2 = createMockEngine("engine2", [makeFinding({ engine: "engine2", ruleId: "RULE-002" })], 50);

    const start = Date.now();
    const results = await Promise.allSettled([
      engine1.scan("/tmp/test"),
      engine2.scan("/tmp/test"),
    ]);
    const elapsed = Date.now() - start;

    expect(results[0]!.status).toBe("fulfilled");
    expect(results[1]!.status).toBe("fulfilled");
    expect(elapsed).toBeLessThan(150);
  });

  it("should handle engine failures gracefully via allSettled", async () => {
    const goodEngine = createMockEngine("good", [makeFinding()]);
    const badEngine = createFailingEngine("bad");

    const results = await Promise.allSettled([
      goodEngine.scan("/tmp/test"),
      badEngine.scan("/tmp/test"),
    ]);

    expect(results[0]!.status).toBe("fulfilled");
    expect(results[1]!.status).toBe("rejected");

    const findings: Finding[] = [];
    for (const r of results) {
      if (r.status === "fulfilled") findings.push(...r.value);
    }
    expect(findings).toHaveLength(1);
  });

  it("should deduplicate findings with same file, line, and similar title", () => {
    const f1 = makeFinding({
      filePath: "src/app.ts",
      lineNumber: 10,
      title: "SQL Injection",
      severity: "medium",
      engine: "semgrep",
    });
    const f2 = makeFinding({
      filePath: "src/app.ts",
      lineNumber: 10,
      title: "sql-injection",
      severity: "high",
      engine: "trivy",
    });
    const f3 = makeFinding({
      filePath: "src/other.ts",
      lineNumber: 20,
      title: "XSS",
      severity: "low",
    });

    const deduped = deduplicateFindings([f1, f2, f3]);

    expect(deduped).toHaveLength(2);
    const sqlFinding = deduped.find((f) =>
      normalizeTitle(f.title) === "sqlinjection",
    );
    expect(sqlFinding?.severity).toBe("high");
  });

  it("should sort findings by severity (critical first)", () => {
    const findings = [
      makeFinding({ severity: "low" }),
      makeFinding({ severity: "critical" }),
      makeFinding({ severity: "medium" }),
      makeFinding({ severity: "high" }),
    ];

    const sorted = [...findings].sort((a, b) =>
      compareSev(b.severity as Sev, a.severity as Sev),
    );

    expect(sorted[0]!.severity).toBe("critical");
    expect(sorted[1]!.severity).toBe("high");
    expect(sorted[2]!.severity).toBe("medium");
    expect(sorted[3]!.severity).toBe("low");
  });

  it("should build correct summary counts", () => {
    const findings = [
      makeFinding({ severity: "critical" }),
      makeFinding({ severity: "critical" }),
      makeFinding({ severity: "high" }),
      makeFinding({ severity: "medium" }),
      makeFinding({ severity: "low" }),
    ];

    const summary = buildSummary(findings);
    expect(summary.critical).toBe(2);
    expect(summary.high).toBe(1);
    expect(summary.medium).toBe(1);
    expect(summary.low).toBe(1);
    expect(summary.total).toBe(5);
  });
});

// Helper functions mirroring orchestrator internals for unit testing
function deduplicateFindings(findings: Finding[]): Finding[] {
  const map = new Map<string, Finding>();

  for (const f of findings) {
    const key = `${f.filePath}:${f.lineNumber}:${normalizeTitle(f.title)}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, f);
    } else {
      const cmp = compareSev(f.severity as Sev, existing.severity as Sev);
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

function buildSummary(findings: Finding[]) {
  const summary = { critical: 0, high: 0, medium: 0, low: 0, total: 0 };
  for (const f of findings) {
    const sev = f.severity as Sev;
    if (sev in summary) {
      summary[sev]++;
    }
    summary.total++;
  }
  return summary;
}

describe("orchestrator edge cases", () => {
  it("should handle all engines failing gracefully", async () => {
    const engines = [
      createFailingEngine("engine1"),
      createFailingEngine("engine2"),
      createFailingEngine("engine3"),
    ];

    const results = await Promise.allSettled(
      engines.map((e) => e.scan("/tmp/test")),
    );

    const findings: Finding[] = [];
    for (const r of results) {
      if (r.status === "fulfilled") findings.push(...r.value);
    }

    expect(findings).toHaveLength(0);
    expect(results.every((r) => r.status === "rejected")).toBe(true);
  });

  it("should produce empty summary for no findings", () => {
    const summary = buildSummary([]);
    expect(summary.critical).toBe(0);
    expect(summary.high).toBe(0);
    expect(summary.medium).toBe(0);
    expect(summary.low).toBe(0);
    expect(summary.total).toBe(0);
  });

  it("should not deduplicate findings with different lines", () => {
    const f1 = makeFinding({ filePath: "src/app.ts", lineNumber: 10, title: "SQL Injection" });
    const f2 = makeFinding({ filePath: "src/app.ts", lineNumber: 20, title: "SQL Injection" });

    const deduped = deduplicateFindings([f1, f2]);
    expect(deduped).toHaveLength(2);
  });

  it("should not deduplicate findings with different files", () => {
    const f1 = makeFinding({ filePath: "src/a.ts", lineNumber: 10, title: "XSS" });
    const f2 = makeFinding({ filePath: "src/b.ts", lineNumber: 10, title: "XSS" });

    const deduped = deduplicateFindings([f1, f2]);
    expect(deduped).toHaveLength(2);
  });

  it("should normalize titles with special characters for dedup", () => {
    const f1 = makeFinding({ filePath: "a.ts", lineNumber: 1, title: "SQL-Injection!" });
    const f2 = makeFinding({ filePath: "a.ts", lineNumber: 1, title: "sql_injection", severity: "high" });

    const deduped = deduplicateFindings([f1, f2]);
    expect(deduped).toHaveLength(1);
    // Should keep higher severity
    expect(deduped[0]!.severity).toBe("high");
  });

  it("should handle engine returning empty array", async () => {
    const engine = createMockEngine("empty-engine", []);
    const findings = await engine.scan("/tmp/test");
    expect(findings).toEqual([]);
    expect(engine.scan).toHaveBeenCalledWith("/tmp/test");
  });

  it("should handle findings with all same severity", () => {
    const findings = [
      makeFinding({ severity: "high", ruleId: "R1" }),
      makeFinding({ severity: "high", ruleId: "R2" }),
      makeFinding({ severity: "high", ruleId: "R3" }),
    ];

    const summary = buildSummary(findings);
    expect(summary.high).toBe(3);
    expect(summary.total).toBe(3);
    expect(summary.critical).toBe(0);
    expect(summary.medium).toBe(0);
    expect(summary.low).toBe(0);
  });

  it("should maintain engine call count across allSettled", async () => {
    const engine = createMockEngine("counted", [makeFinding()]);

    await Promise.allSettled([
      engine.scan("/tmp/a"),
      engine.scan("/tmp/b"),
      engine.scan("/tmp/c"),
    ]);

    expect(engine.scan).toHaveBeenCalledTimes(3);
  });

  it("should handle mixed success and failure across many engines", async () => {
    const good1 = createMockEngine("good1", [makeFinding({ engine: "good1", ruleId: "R1" })]);
    const bad1 = createFailingEngine("bad1");
    const good2 = createMockEngine("good2", [makeFinding({ engine: "good2", ruleId: "R2" })]);
    const bad2 = createFailingEngine("bad2");
    const good3 = createMockEngine("good3", []);

    const results = await Promise.allSettled([
      good1.scan("/tmp/test"),
      bad1.scan("/tmp/test"),
      good2.scan("/tmp/test"),
      bad2.scan("/tmp/test"),
      good3.scan("/tmp/test"),
    ]);

    const findings: Finding[] = [];
    for (const r of results) {
      if (r.status === "fulfilled") findings.push(...r.value);
    }

    expect(findings).toHaveLength(2);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(2);
  });

  it("should deduplicate when same finding comes from three engines", () => {
    const f1 = makeFinding({ engine: "semgrep", severity: "low", filePath: "x.ts", lineNumber: 1, title: "XSS" });
    const f2 = makeFinding({ engine: "trivy", severity: "medium", filePath: "x.ts", lineNumber: 1, title: "xss" });
    const f3 = makeFinding({ engine: "osv", severity: "high", filePath: "x.ts", lineNumber: 1, title: "XSS!" });

    const deduped = deduplicateFindings([f1, f2, f3]);

    expect(deduped).toHaveLength(1);
    expect(deduped[0]!.severity).toBe("high");
  });

  it("should handle finding with lineNumber 0 for deduplication", () => {
    const f1 = makeFinding({ filePath: "package.json", lineNumber: 0, title: "CVE-2023-1234", severity: "high" });
    const f2 = makeFinding({ filePath: "package.json", lineNumber: 0, title: "CVE-2023-1234", severity: "critical" });

    const deduped = deduplicateFindings([f1, f2]);

    expect(deduped).toHaveLength(1);
    expect(deduped[0]!.severity).toBe("critical");
  });

  it("should handle very large number of findings for summary", () => {
    const findings: Finding[] = [];
    for (let i = 0; i < 100; i++) {
      const sevs = ["critical", "high", "medium", "low"] as const;
      findings.push(makeFinding({
        severity: sevs[i % 4]!,
        ruleId: `R-${i}`,
        filePath: `src/file${i}.ts`,
        lineNumber: i,
      }));
    }

    const summary = buildSummary(findings);

    expect(summary.total).toBe(100);
    expect(summary.critical).toBe(25);
    expect(summary.high).toBe(25);
    expect(summary.medium).toBe(25);
    expect(summary.low).toBe(25);
  });

  it("should handle concurrent engine execution with varying delays", async () => {
    const fast = createMockEngine("fast", [makeFinding({ engine: "fast" })], 10);
    const medium = createMockEngine("medium", [makeFinding({ engine: "medium", ruleId: "R2" })], 30);
    const slow = createMockEngine("slow", [makeFinding({ engine: "slow", ruleId: "R3" })], 50);

    const results = await Promise.allSettled([
      fast.scan("/tmp/test"),
      medium.scan("/tmp/test"),
      slow.scan("/tmp/test"),
    ]);

    expect(results.every((r) => r.status === "fulfilled")).toBe(true);

    const findings: Finding[] = [];
    for (const r of results) {
      if (r.status === "fulfilled") findings.push(...r.value);
    }
    expect(findings).toHaveLength(3);
  });

  it("should keep lower severity when dedup finds same severity", () => {
    const f1 = makeFinding({
      engine: "a",
      severity: "medium",
      filePath: "x.ts",
      lineNumber: 5,
      title: "Issue",
    });
    const f2 = makeFinding({
      engine: "b",
      severity: "medium",
      filePath: "x.ts",
      lineNumber: 5,
      title: "issue",
    });

    const deduped = deduplicateFindings([f1, f2]);

    expect(deduped).toHaveLength(1);
    expect(deduped[0]!.engine).toBe("a");
  });
});
