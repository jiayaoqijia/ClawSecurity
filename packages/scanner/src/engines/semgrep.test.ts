import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock execa before importing the engine
vi.mock("execa", () => ({
  execa: vi.fn(),
}));

// Mock shared to avoid pulling in drizzle deps
vi.mock("@clawsec/shared", () => {
  let counter = 0;
  return {
    generateId: vi.fn(() => `semgrep-id-${counter++}`),
  };
});

const { execa } = await import("execa");
const { SemgrepEngine } = await import("./semgrep.js");

describe("SemgrepEngine", () => {
  let engine: InstanceType<typeof SemgrepEngine>;

  beforeEach(() => {
    vi.clearAllMocks();
    engine = new SemgrepEngine();
  });

  it("has name 'semgrep'", () => {
    expect(engine.name).toBe("semgrep");
  });

  it("returns empty array when disabled via config", async () => {
    const result = await engine.scan("/tmp/repo", { enabled: false });
    expect(result).toEqual([]);
    expect(vi.mocked(execa)).not.toHaveBeenCalled();
  });

  it("parses Semgrep JSON output correctly", async () => {
    const semgrepOutput = {
      results: [
        {
          check_id: "javascript.lang.security.detect-eval.detect-eval",
          path: "src/app.ts",
          start: { line: 42 },
          extra: {
            message: "Detected the use of eval(). Avoid using eval().",
            severity: "WARNING",
            metadata: {
              owasp: ["A03:2021"],
              cwe: ["CWE-95"],
            },
          },
        },
        {
          check_id: "typescript.lang.security.audit.sqli.sql-injection",
          path: "src/db.ts",
          start: { line: 15 },
          extra: {
            message: "SQL injection vulnerability detected.",
            severity: "ERROR",
            metadata: {
              owasp: ["A03:2021"],
              cwe: ["CWE-89"],
            },
          },
        },
      ],
    };

    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(semgrepOutput),
      stderr: "",
      exitCode: 0,
    } as never);

    const findings = await engine.scan("/tmp/repo");

    expect(findings).toHaveLength(2);

    // First finding: WARNING -> high
    expect(findings[0]!.engine).toBe("semgrep");
    expect(findings[0]!.ruleId).toBe(
      "javascript.lang.security.detect-eval.detect-eval",
    );
    expect(findings[0]!.severity).toBe("high");
    expect(findings[0]!.filePath).toBe("src/app.ts");
    expect(findings[0]!.lineNumber).toBe(42);
    expect(findings[0]!.title).toBe("detect-eval");
    expect(findings[0]!.owaspCategory).toBe("A03:2021");
    expect(findings[0]!.cweId).toBe("CWE-95");

    // Second finding: ERROR -> critical
    expect(findings[1]!.severity).toBe("critical");
    expect(findings[1]!.ruleId).toBe(
      "typescript.lang.security.audit.sqli.sql-injection",
    );
  });

  it("maps severity ERROR -> critical", async () => {
    const output = {
      results: [
        {
          check_id: "rule.error",
          path: "f.ts",
          start: { line: 1 },
          extra: { message: "test", severity: "ERROR" },
        },
      ],
    };

    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(output),
    } as never);

    const findings = await engine.scan("/tmp/repo");
    expect(findings[0]!.severity).toBe("critical");
  });

  it("maps severity WARNING -> high", async () => {
    const output = {
      results: [
        {
          check_id: "rule.warn",
          path: "f.ts",
          start: { line: 1 },
          extra: { message: "test", severity: "WARNING" },
        },
      ],
    };

    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(output),
    } as never);

    const findings = await engine.scan("/tmp/repo");
    expect(findings[0]!.severity).toBe("high");
  });

  it("maps severity INFO -> medium", async () => {
    const output = {
      results: [
        {
          check_id: "rule.info",
          path: "f.ts",
          start: { line: 1 },
          extra: { message: "test", severity: "INFO" },
        },
      ],
    };

    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(output),
    } as never);

    const findings = await engine.scan("/tmp/repo");
    expect(findings[0]!.severity).toBe("medium");
  });

  it("maps unknown severity -> low", async () => {
    const output = {
      results: [
        {
          check_id: "rule.other",
          path: "f.ts",
          start: { line: 1 },
          extra: { message: "test", severity: "NOTICE" },
        },
      ],
    };

    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(output),
    } as never);

    const findings = await engine.scan("/tmp/repo");
    expect(findings[0]!.severity).toBe("low");
  });

  it("returns empty array when semgrep is not installed (ENOENT)", async () => {
    const error = new Error("spawn semgrep ENOENT");
    (error as NodeJS.ErrnoException).code = "ENOENT";
    vi.mocked(execa).mockRejectedValue(error);

    const findings = await engine.scan("/tmp/repo");
    expect(findings).toEqual([]);
  });

  it("returns empty array on ENOENT in message", async () => {
    const error = new Error("ENOENT: semgrep not found");
    vi.mocked(execa).mockRejectedValue(error);

    const findings = await engine.scan("/tmp/repo");
    expect(findings).toEqual([]);
  });

  it("parses findings from exit code 1 (findings present)", async () => {
    const output = {
      results: [
        {
          check_id: "rule.test",
          path: "src/test.ts",
          start: { line: 5 },
          extra: { message: "issue found", severity: "WARNING" },
        },
      ],
    };

    const error = Object.assign(new Error("exit code 1"), {
      stdout: JSON.stringify(output),
      exitCode: 1,
    });

    vi.mocked(execa).mockRejectedValue(error);

    const findings = await engine.scan("/tmp/repo");
    expect(findings).toHaveLength(1);
    expect(findings[0]!.ruleId).toBe("rule.test");
  });

  it("returns empty results for empty output", async () => {
    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify({ results: [] }),
    } as never);

    const findings = await engine.scan("/tmp/repo");
    expect(findings).toEqual([]);
  });

  it("rethrows non-ENOENT errors without stdout", async () => {
    const error = new Error("timeout exceeded");
    vi.mocked(execa).mockRejectedValue(error);

    await expect(engine.scan("/tmp/repo")).rejects.toThrow("timeout exceeded");
  });

  it("uses custom rules from config", async () => {
    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify({ results: [] }),
    } as never);

    await engine.scan("/tmp/repo", {
      enabled: true,
      rules: ["p/security-audit", "p/owasp-top-ten"],
    });

    expect(vi.mocked(execa)).toHaveBeenCalledWith(
      "semgrep",
      expect.arrayContaining(["p/security-audit", "p/owasp-top-ten"]),
      expect.any(Object),
    );
  });

  it("respects custom timeout from config", async () => {
    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify({ results: [] }),
    } as never);

    await engine.scan("/tmp/repo", { enabled: true, timeout: 60_000 });

    expect(vi.mocked(execa)).toHaveBeenCalledWith(
      "semgrep",
      expect.any(Array),
      { timeout: 60_000 },
    );
  });

  it("includes bundled rules directory in semgrep args by default", async () => {
    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify({ results: [] }),
    } as never);

    await engine.scan("/tmp/repo", { enabled: true });

    const call = vi.mocked(execa).mock.calls[0]!;
    const args = call[1] as string[];
    // Should have --config auto AND --config <rulesDir>
    const configIndices = args.reduce<number[]>((acc, arg, i) => {
      if (arg === "--config") acc.push(i);
      return acc;
    }, []);
    expect(configIndices.length).toBeGreaterThanOrEqual(2);
    // The last --config value should be a path containing "rules"
    const lastConfigIdx = configIndices[configIndices.length - 1]!;
    expect(args[lastConfigIdx + 1]).toMatch(/rules/);
  });

  it("uses custom rules directory when customRulesDir is set", async () => {
    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify({ results: [] }),
    } as never);

    await engine.scan("/tmp/repo", {
      enabled: true,
      customRulesDir: "/custom/rules/path",
    });

    const call = vi.mocked(execa).mock.calls[0]!;
    const args = call[1] as string[];
    expect(args).toContain("/custom/rules/path");
  });

  it("handles finding without metadata", async () => {
    const output = {
      results: [
        {
          check_id: "simple.rule",
          path: "index.ts",
          start: { line: 1 },
          extra: { message: "simple issue", severity: "INFO" },
        },
      ],
    };

    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(output),
    } as never);

    const findings = await engine.scan("/tmp/repo");
    expect(findings[0]!.owaspCategory).toBeUndefined();
    expect(findings[0]!.cweId).toBeUndefined();
  });
});
