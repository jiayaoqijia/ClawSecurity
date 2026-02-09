import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Command } from "commander";
import type { ScanResult } from "@clawsec/shared";

// Mock @clawsec/scanner
vi.mock("@clawsec/scanner", () => ({
  scanTarget: vi.fn(),
}));

// Mock node:fs/promises
vi.mock("node:fs/promises", () => ({
  writeFile: vi.fn().mockResolvedValue(undefined),
}));

const { scanTarget } = await import("@clawsec/scanner");
const { writeFile } = await import("node:fs/promises");
const { registerReportCommand } = await import("./report.js");

function makeScanResult(overrides: Partial<ScanResult> = {}): ScanResult {
  return {
    scanId: "scan-test",
    target: "/tmp/test",
    timestamp: "2026-01-15T00:00:00.000Z",
    summary: { critical: 0, high: 0, medium: 0, low: 0, total: 0 },
    findings: [],
    ...overrides,
  };
}

describe("report command", () => {
  let program: Command;
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    program = new Command();
    program.exitOverride();
    registerReportCommand(program);
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  it("generates a markdown report and prints to stdout", async () => {
    vi.mocked(scanTarget).mockResolvedValue(
      makeScanResult({
        findings: [
          {
            id: "f1",
            scanId: "scan-test",
            engine: "semgrep",
            ruleId: "xss-001",
            severity: "high",
            filePath: "src/app.ts",
            lineNumber: 10,
            title: "XSS vulnerability",
            description: "Found XSS",
            fixAvailable: true,
            estimatedLoc: 3,
          },
        ],
        summary: { critical: 0, high: 1, medium: 0, low: 0, total: 1 },
      }),
    );

    await program.parseAsync(["node", "clawsec", "report", "/tmp/test"]);

    expect(scanTarget).toHaveBeenCalledWith("/tmp/test", { engines: undefined });
    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("# ClawSecurity Report");
    expect(output).toContain("XSS vulnerability");
    expect(output).toContain("**Engine:** semgrep");
  });

  it("writes report to file with --output", async () => {
    vi.mocked(scanTarget).mockResolvedValue(makeScanResult());

    await program.parseAsync([
      "node",
      "clawsec",
      "report",
      "/tmp/test",
      "--output",
      "/tmp/report.md",
    ]);

    expect(writeFile).toHaveBeenCalledWith(
      "/tmp/report.md",
      expect.stringContaining("# ClawSecurity Report"),
      "utf-8",
    );
    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Report written to");
  });

  it("passes engines to scanTarget", async () => {
    vi.mocked(scanTarget).mockResolvedValue(makeScanResult());

    await program.parseAsync([
      "node",
      "clawsec",
      "report",
      "/tmp/test",
      "--engines",
      "semgrep,trivy",
    ]);

    expect(scanTarget).toHaveBeenCalledWith("/tmp/test", {
      engines: ["semgrep", "trivy"],
    });
  });

  it("includes summary table in report", async () => {
    vi.mocked(scanTarget).mockResolvedValue(
      makeScanResult({
        summary: { critical: 2, high: 3, medium: 1, low: 5, total: 11 },
      }),
    );

    await program.parseAsync(["node", "clawsec", "report", "/tmp/test"]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("## Summary");
    expect(output).toContain("| Critical | 2 |");
    expect(output).toContain("| High     | 3 |");
    expect(output).toContain("| **Total**| **11** |");
  });

  it("groups findings by severity in report", async () => {
    vi.mocked(scanTarget).mockResolvedValue(
      makeScanResult({
        findings: [
          {
            id: "f1",
            scanId: "scan-test",
            engine: "semgrep",
            ruleId: "r1",
            severity: "critical",
            filePath: "a.ts",
            lineNumber: 1,
            title: "Critical bug",
            description: "Very bad",
            fixAvailable: false,
            estimatedLoc: 0,
          },
          {
            id: "f2",
            scanId: "scan-test",
            engine: "trivy",
            ruleId: "CVE-123",
            severity: "low",
            filePath: "b.ts",
            lineNumber: 5,
            title: "Low vuln",
            description: "Minor",
            fixAvailable: false,
            estimatedLoc: 0,
          },
        ],
        summary: { critical: 1, high: 0, medium: 0, low: 1, total: 2 },
      }),
    );

    await program.parseAsync(["node", "clawsec", "report", "/tmp/test"]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("## Critical Findings");
    expect(output).toContain("## Low Findings");
    expect(output).toContain("Critical bug");
    expect(output).toContain("Low vuln");
  });

  it("includes OWASP mapping when findings have owaspCategory", async () => {
    vi.mocked(scanTarget).mockResolvedValue(
      makeScanResult({
        findings: [
          {
            id: "f1",
            scanId: "scan-test",
            engine: "semgrep",
            ruleId: "sqli",
            severity: "critical",
            filePath: "db.ts",
            lineNumber: 20,
            title: "SQL Injection",
            description: "SQLi found",
            fixAvailable: true,
            estimatedLoc: 5,
            owaspCategory: "A03:2021 Injection",
          },
        ],
        summary: { critical: 1, high: 0, medium: 0, low: 0, total: 1 },
      }),
    );

    await program.parseAsync(["node", "clawsec", "report", "/tmp/test"]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("## OWASP Mapping");
    expect(output).toContain("A03:2021 Injection");
  });

  it("includes CWE in finding details when present", async () => {
    vi.mocked(scanTarget).mockResolvedValue(
      makeScanResult({
        findings: [
          {
            id: "f1",
            scanId: "scan-test",
            engine: "semgrep",
            ruleId: "xss",
            severity: "high",
            filePath: "app.ts",
            lineNumber: 1,
            title: "XSS",
            description: "XSS found",
            fixAvailable: false,
            estimatedLoc: 0,
            cweId: "CWE-79",
          },
        ],
        summary: { critical: 0, high: 1, medium: 0, low: 0, total: 1 },
      }),
    );

    await program.parseAsync(["node", "clawsec", "report", "/tmp/test"]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("**CWE:** CWE-79");
  });

  it("generates empty report with no findings", async () => {
    vi.mocked(scanTarget).mockResolvedValue(makeScanResult());

    await program.parseAsync(["node", "clawsec", "report", "/tmp/test"]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("# ClawSecurity Report");
    expect(output).toContain("| **Total**| **0** |");
  });
});
