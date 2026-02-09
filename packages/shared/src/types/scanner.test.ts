import { describe, it, expect } from "vitest";
import type {
  ScanEngine,
  SeverityLevel,
  Finding,
  ScanResult,
  EngineConfig,
} from "./scanner.js";

describe("ScanEngine type", () => {
  it("accepts all valid engine values", () => {
    const engines: ScanEngine[] = [
      "semgrep",
      "bandit",
      "trivy",
      "osv-scanner",
      "openclaw-monitor",
    ];
    expect(engines).toHaveLength(5);
  });
});

describe("SeverityLevel type", () => {
  it("accepts all valid severity values", () => {
    const levels: SeverityLevel[] = ["critical", "high", "medium", "low"];
    expect(levels).toHaveLength(4);
  });

  it("can be used for comparison", () => {
    const order: Record<SeverityLevel, number> = {
      critical: 4,
      high: 3,
      medium: 2,
      low: 1,
    };
    expect(order["critical"]).toBeGreaterThan(order["high"]);
    expect(order["high"]).toBeGreaterThan(order["medium"]);
    expect(order["medium"]).toBeGreaterThan(order["low"]);
  });
});

describe("Finding type", () => {
  it("has all required fields", () => {
    const finding: Finding = {
      id: "find-001",
      scanId: "scan-001",
      engine: "semgrep",
      ruleId: "xss-001",
      severity: "high",
      filePath: "src/app.ts",
      lineNumber: 42,
      title: "XSS vulnerability",
      description: "Unsanitized input in template",
      fixAvailable: true,
      estimatedLoc: 15,
    };
    expect(finding.id).toBe("find-001");
    expect(finding.engine).toBe("semgrep");
    expect(finding.fixAvailable).toBe(true);
  });

  it("supports optional owaspCategory and cweId", () => {
    const finding: Finding = {
      id: "find-002",
      scanId: "scan-001",
      engine: "trivy",
      ruleId: "cve-2024-001",
      severity: "critical",
      filePath: "package.json",
      lineNumber: 0,
      title: "Critical CVE",
      description: "Known vulnerability in dependency",
      owaspCategory: "A06:2021-Vulnerable Components",
      cweId: "CWE-1395",
      fixAvailable: false,
      estimatedLoc: 0,
    };
    expect(finding.owaspCategory).toBe("A06:2021-Vulnerable Components");
    expect(finding.cweId).toBe("CWE-1395");
  });

  it("finding without fix has fixAvailable false and zero LOC", () => {
    const finding: Finding = {
      id: "find-003",
      scanId: "scan-001",
      engine: "osv-scanner",
      ruleId: "GHSA-001",
      severity: "medium",
      filePath: "go.mod",
      lineNumber: 5,
      title: "Dependency vulnerability",
      description: "Outdated package",
      fixAvailable: false,
      estimatedLoc: 0,
    };
    expect(finding.fixAvailable).toBe(false);
    expect(finding.estimatedLoc).toBe(0);
  });
});

describe("ScanResult type", () => {
  it("has all required fields with correct structure", () => {
    const result: ScanResult = {
      scanId: "scan-001",
      target: "/tmp/test-repo",
      timestamp: "2026-02-09T12:00:00.000Z",
      summary: {
        critical: 1,
        high: 2,
        medium: 3,
        low: 4,
        total: 10,
      },
      findings: [],
    };
    expect(result.scanId).toBe("scan-001");
    expect(result.summary.total).toBe(10);
    expect(result.summary.critical).toBe(1);
    expect(result.findings).toEqual([]);
  });

  it("summary total matches sum of severity counts", () => {
    const summary = { critical: 2, high: 3, medium: 5, low: 1, total: 11 };
    const sum = summary.critical + summary.high + summary.medium + summary.low;
    expect(sum).toBe(summary.total);
  });

  it("timestamp is in ISO format", () => {
    const result: ScanResult = {
      scanId: "scan-002",
      target: "/tmp/repo",
      timestamp: new Date().toISOString(),
      summary: { critical: 0, high: 0, medium: 0, low: 0, total: 0 },
      findings: [],
    };
    expect(result.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

describe("EngineConfig type", () => {
  it("accepts minimal config with enabled flag", () => {
    const config: EngineConfig = { enabled: true };
    expect(config.enabled).toBe(true);
    expect(config.rules).toBeUndefined();
    expect(config.timeout).toBeUndefined();
    expect(config.customRulesDir).toBeUndefined();
  });

  it("accepts config with all optional fields", () => {
    const config: EngineConfig = {
      enabled: true,
      rules: ["rule-1", "rule-2"],
      timeout: 60000,
      customRulesDir: "/home/user/custom-rules",
    };
    expect(config.rules).toHaveLength(2);
    expect(config.timeout).toBe(60000);
    expect(config.customRulesDir).toBe("/home/user/custom-rules");
  });

  it("disabled config", () => {
    const config: EngineConfig = { enabled: false };
    expect(config.enabled).toBe(false);
  });
});
