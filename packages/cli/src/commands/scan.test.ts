import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Command } from "commander";
import type { ScanResult } from "@clawsec/shared";

// Mock @clawsec/scanner
vi.mock("@clawsec/scanner", () => ({
  scanTarget: vi.fn(),
}));

const { scanTarget } = await import("@clawsec/scanner");
const { registerScanCommand } = await import("./scan.js");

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

describe("scan command", () => {
  let program: Command;
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    program = new Command();
    program.exitOverride(); // Prevent process.exit
    registerScanCommand(program);
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    process.exitCode = undefined;
  });

  afterEach(() => {
    logSpy.mockRestore();
    process.exitCode = undefined;
  });

  it("runs scan on target path and displays table output", async () => {
    const result = makeScanResult({
      findings: [
        {
          id: "f1",
          scanId: "scan-test",
          engine: "semgrep",
          ruleId: "xss-001",
          severity: "high",
          filePath: "src/app.ts",
          lineNumber: 42,
          title: "XSS vulnerability",
          description: "Cross-site scripting",
          fixAvailable: true,
          estimatedLoc: 3,
        },
      ],
      summary: { critical: 0, high: 1, medium: 0, low: 0, total: 1 },
    });

    vi.mocked(scanTarget).mockResolvedValue(result);

    await program.parseAsync(["node", "clawsec", "scan", "/tmp/test"]);

    expect(scanTarget).toHaveBeenCalledWith("/tmp/test", { engines: undefined });

    // Table headers should be printed
    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("SEVERITY");
    expect(output).toContain("ENGINE");
    expect(output).toContain("LOCATION");
    expect(output).toContain("TITLE");
    expect(output).toContain("src/app.ts:42");
    expect(output).toContain("XSS vulnerability");
  });

  it("outputs JSON when --json flag is passed", async () => {
    const result = makeScanResult({
      findings: [
        {
          id: "f1",
          scanId: "scan-test",
          engine: "trivy",
          ruleId: "CVE-2024-001",
          severity: "critical",
          filePath: "package.json",
          lineNumber: 1,
          title: "Vulnerable dependency",
          description: "Critical CVE",
          fixAvailable: false,
          estimatedLoc: 0,
        },
      ],
      summary: { critical: 1, high: 0, medium: 0, low: 0, total: 1 },
    });

    vi.mocked(scanTarget).mockResolvedValue(result);

    await program.parseAsync(["node", "clawsec", "scan", "/tmp/test", "--json"]);

    // JSON output should be parseable
    const jsonCall = logSpy.mock.calls.find((c: unknown[]) => {
      try {
        JSON.parse(String(c[0]));
        return true;
      } catch {
        return false;
      }
    });

    expect(jsonCall).toBeDefined();
    const parsed = JSON.parse(String(jsonCall![0]));
    expect(parsed.scanId).toBe("scan-test");
    expect(parsed.findings).toHaveLength(1);
    expect(parsed.findings[0].severity).toBe("critical");
  });

  it("filters findings by severity", async () => {
    const result = makeScanResult({
      findings: [
        {
          id: "f1",
          scanId: "scan-test",
          engine: "semgrep",
          ruleId: "r1",
          severity: "critical",
          filePath: "a.ts",
          lineNumber: 1,
          title: "Critical issue",
          description: "",
          fixAvailable: false,
          estimatedLoc: 0,
        },
        {
          id: "f2",
          scanId: "scan-test",
          engine: "semgrep",
          ruleId: "r2",
          severity: "low",
          filePath: "b.ts",
          lineNumber: 5,
          title: "Low issue",
          description: "",
          fixAvailable: false,
          estimatedLoc: 0,
        },
      ],
      summary: { critical: 1, high: 0, medium: 0, low: 1, total: 2 },
    });

    vi.mocked(scanTarget).mockResolvedValue(result);

    await program.parseAsync([
      "node",
      "clawsec",
      "scan",
      "/tmp/test",
      "--severity",
      "critical",
    ]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Critical issue");
    expect(output).not.toContain("Low issue");
  });

  it("shows 'No findings.' when no matches after severity filter", async () => {
    const result = makeScanResult({
      findings: [
        {
          id: "f1",
          scanId: "scan-test",
          engine: "semgrep",
          ruleId: "r1",
          severity: "low",
          filePath: "a.ts",
          lineNumber: 1,
          title: "Low issue",
          description: "",
          fixAvailable: false,
          estimatedLoc: 0,
        },
      ],
      summary: { critical: 0, high: 0, medium: 0, low: 1, total: 1 },
    });

    vi.mocked(scanTarget).mockResolvedValue(result);

    await program.parseAsync([
      "node",
      "clawsec",
      "scan",
      "/tmp/test",
      "--severity",
      "critical",
    ]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("No findings.");
  });

  it("sets exit code 1 when critical findings exist", async () => {
    const result = makeScanResult({
      summary: { critical: 2, high: 0, medium: 0, low: 0, total: 2 },
    });

    vi.mocked(scanTarget).mockResolvedValue(result);

    await program.parseAsync(["node", "clawsec", "scan", "/tmp/test"]);

    expect(process.exitCode).toBe(1);
  });

  it("sets exit code 1 when high findings exist", async () => {
    const result = makeScanResult({
      summary: { critical: 0, high: 3, medium: 0, low: 0, total: 3 },
    });

    vi.mocked(scanTarget).mockResolvedValue(result);

    await program.parseAsync(["node", "clawsec", "scan", "/tmp/test"]);

    expect(process.exitCode).toBe(1);
  });

  it("does not set exit code when only medium/low findings", async () => {
    const result = makeScanResult({
      summary: { critical: 0, high: 0, medium: 5, low: 3, total: 8 },
    });

    vi.mocked(scanTarget).mockResolvedValue(result);

    await program.parseAsync(["node", "clawsec", "scan", "/tmp/test"]);

    expect(process.exitCode).toBeUndefined();
  });

  it("passes engine list via --engines flag", async () => {
    vi.mocked(scanTarget).mockResolvedValue(makeScanResult());

    await program.parseAsync([
      "node",
      "clawsec",
      "scan",
      "/tmp/test",
      "--engines",
      "semgrep,trivy",
    ]);

    expect(scanTarget).toHaveBeenCalledWith("/tmp/test", {
      engines: ["semgrep", "trivy"],
    });
  });

  it("prints summary line with finding counts", async () => {
    const result = makeScanResult({
      summary: { critical: 1, high: 2, medium: 3, low: 4, total: 10 },
    });

    vi.mocked(scanTarget).mockResolvedValue(result);

    await program.parseAsync(["node", "clawsec", "scan", "/tmp/test"]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Found 10 findings");
    expect(output).toContain("1 critical");
    expect(output).toContain("2 high");
    expect(output).toContain("3 medium");
    expect(output).toContain("4 low");
  });
});
