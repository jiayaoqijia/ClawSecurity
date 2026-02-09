import { describe, bench } from "vitest";

/**
 * Benchmarks for scanner engine hot paths.
 * Run with: pnpm --filter @clawsec/scanner exec vitest bench
 */

describe("rule matching", () => {
  const rules = Array.from({ length: 50 }, (_, i) => ({
    id: `rule-${i}`,
    pattern: new RegExp(`(eval|exec|Function)\\s*\\(`, "g"),
    severity: (["critical", "high", "medium", "low"] as const)[i % 4]!,
    message: `Security rule ${i} violation`,
  }));

  const sampleCode = `
    const x = eval("alert(1)");
    function doSomething() {
      return new Function("return this")();
    }
    const cmd = require("child_process").exec("ls -la");
    console.log("safe code");
    const safe = JSON.parse('{}');
  `.repeat(20);

  bench("match 50 rules against code block", () => {
    for (const rule of rules) {
      rule.pattern.lastIndex = 0;
      const matches: string[] = [];
      let m;
      while ((m = rule.pattern.exec(sampleCode)) !== null) {
        matches.push(m[0]);
      }
    }
  });

  bench("match single rule against large input", () => {
    const largeInput = sampleCode.repeat(10);
    const rule = rules[0]!;
    rule.pattern.lastIndex = 0;
    const matches: string[] = [];
    let m;
    while ((m = rule.pattern.exec(largeInput)) !== null) {
      matches.push(m[0]!);
    }
  });
});

describe("finding aggregation", () => {
  const findings = Array.from({ length: 1000 }, (_, i) => ({
    id: `f-${i}`,
    engine: (["semgrep", "trivy", "osv-scanner"] as const)[i % 3]!,
    severity: (["critical", "high", "medium", "low"] as const)[i % 4]!,
    filePath: `src/module-${i % 20}/file-${i % 100}.ts`,
    lineNumber: (i * 13) % 500 + 1,
    title: `Finding ${i % 30}`,
    ruleId: `rule-${i % 25}`,
  }));

  bench("aggregate 1000 findings by engine", () => {
    const byEngine: Record<string, number> = {};
    for (const f of findings) {
      byEngine[f.engine] = (byEngine[f.engine] ?? 0) + 1;
    }
  });

  bench("aggregate 1000 findings by severity", () => {
    const bySeverity: Record<string, number> = {};
    for (const f of findings) {
      bySeverity[f.severity] = (bySeverity[f.severity] ?? 0) + 1;
    }
  });

  bench("aggregate 1000 findings by file", () => {
    const byFile = new Map<string, number>();
    for (const f of findings) {
      byFile.set(f.filePath, (byFile.get(f.filePath) ?? 0) + 1);
    }
  });

  bench("group and count findings by rule", () => {
    const byRule = new Map<string, number>();
    for (const f of findings) {
      byRule.set(f.ruleId, (byRule.get(f.ruleId) ?? 0) + 1);
    }
    // Sort by frequency
    [...byRule.entries()].sort((a, b) => b[1] - a[1]);
  });

  bench("deduplicate 1000 findings by location", () => {
    const seen = new Set<string>();
    const deduped: typeof findings = [];
    for (const f of findings) {
      const key = `${f.filePath}:${f.lineNumber}:${f.title}`;
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(f);
      }
    }
  });
});
