import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("execa", () => ({
  execa: vi.fn(),
}));

vi.mock("@clawsec/shared", () => {
  let counter = 0;
  return {
    generateId: vi.fn(() => `osv-id-${counter++}`),
  };
});

const { execa } = await import("execa");
const { OsvScannerEngine } = await import("./osv-scanner.js");

describe("OsvScannerEngine", () => {
  let engine: InstanceType<typeof OsvScannerEngine>;

  beforeEach(() => {
    vi.clearAllMocks();
    engine = new OsvScannerEngine();
  });

  it("has name 'osv-scanner'", () => {
    expect(engine.name).toBe("osv-scanner");
  });

  it("returns empty array when disabled via config", async () => {
    const result = await engine.scan("/tmp/repo", { enabled: false });
    expect(result).toEqual([]);
    expect(vi.mocked(execa)).not.toHaveBeenCalled();
  });

  it("parses OSV Scanner JSON output correctly", async () => {
    const osvOutput = {
      results: [
        {
          source: { path: "package.json" },
          packages: [
            {
              package: { name: "express", version: "4.17.0", ecosystem: "npm" },
              vulnerabilities: [
                {
                  id: "GHSA-1234-5678",
                  summary: "Express open redirect vulnerability",
                  details: "Express has an open redirect vulnerability in versions < 4.18.0",
                  database_specific: { severity: "HIGH" },
                },
              ],
            },
          ],
        },
      ],
    };

    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(osvOutput),
    } as never);

    const findings = await engine.scan("/tmp/repo");

    expect(findings).toHaveLength(1);
    expect(findings[0]!.engine).toBe("osv-scanner");
    expect(findings[0]!.ruleId).toBe("GHSA-1234-5678");
    expect(findings[0]!.severity).toBe("high");
    expect(findings[0]!.filePath).toBe("package.json");
    expect(findings[0]!.title).toBe("Express open redirect vulnerability");
    expect(findings[0]!.description).toBe(
      "Express has an open redirect vulnerability in versions < 4.18.0",
    );
  });

  it("handles multiple packages with multiple vulnerabilities", async () => {
    const osvOutput = {
      results: [
        {
          source: { path: "requirements.txt" },
          packages: [
            {
              package: { name: "django", version: "3.1.0", ecosystem: "PyPI" },
              vulnerabilities: [
                { id: "GHSA-aaaa", summary: "Django SQL injection", database_specific: { severity: "CRITICAL" } },
                { id: "GHSA-bbbb", summary: "Django XSS", database_specific: { severity: "MEDIUM" } },
              ],
            },
            {
              package: { name: "flask", version: "1.0.0", ecosystem: "PyPI" },
              vulnerabilities: [
                { id: "GHSA-cccc", summary: "Flask CSRF bypass", database_specific: { severity: "HIGH" } },
              ],
            },
          ],
        },
      ],
    };

    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(osvOutput),
    } as never);

    const findings = await engine.scan("/tmp/repo");

    expect(findings).toHaveLength(3);
    expect(findings[0]!.severity).toBe("critical");
    expect(findings[1]!.severity).toBe("medium");
    expect(findings[2]!.severity).toBe("high");
  });

  it("maps severity correctly", async () => {
    const createVulnWithSeverity = (id: string, severity: string | undefined) => ({
      results: [
        {
          source: { path: "pkg.json" },
          packages: [
            {
              package: { name: "pkg", version: "1.0.0", ecosystem: "npm" },
              vulnerabilities: [
                {
                  id,
                  summary: id,
                  database_specific: severity ? { severity } : undefined,
                },
              ],
            },
          ],
        },
      ],
    });

    // CRITICAL
    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(createVulnWithSeverity("v1", "CRITICAL")),
    } as never);
    let findings = await engine.scan("/tmp/repo");
    expect(findings[0]!.severity).toBe("critical");

    // MODERATE -> medium
    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(createVulnWithSeverity("v2", "MODERATE")),
    } as never);
    findings = await engine.scan("/tmp/repo");
    expect(findings[0]!.severity).toBe("medium");

    // undefined severity -> medium
    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(createVulnWithSeverity("v3", undefined)),
    } as never);
    findings = await engine.scan("/tmp/repo");
    expect(findings[0]!.severity).toBe("medium");
  });

  it("returns empty array when osv-scanner is not installed (ENOENT)", async () => {
    const error = new Error("spawn osv-scanner ENOENT");
    (error as NodeJS.ErrnoException).code = "ENOENT";
    vi.mocked(execa).mockRejectedValue(error);

    const findings = await engine.scan("/tmp/repo");
    expect(findings).toEqual([]);
  });

  it("parses findings from exit code 1 (vulnerabilities found)", async () => {
    const output = {
      results: [
        {
          source: { path: "go.sum" },
          packages: [
            {
              package: { name: "golang.org/x/net", version: "0.0.0", ecosystem: "Go" },
              vulnerabilities: [
                { id: "GO-2023-001", summary: "HTTP/2 DoS" },
              ],
            },
          ],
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
    expect(findings[0]!.ruleId).toBe("GO-2023-001");
  });

  it("returns empty array for empty results", async () => {
    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify({ results: [] }),
    } as never);

    const findings = await engine.scan("/tmp/repo");
    expect(findings).toEqual([]);
  });

  it("returns empty array when results is undefined", async () => {
    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify({}),
    } as never);

    const findings = await engine.scan("/tmp/repo");
    expect(findings).toEqual([]);
  });

  it("rethrows non-ENOENT errors without stdout", async () => {
    const error = new Error("network failure");
    vi.mocked(execa).mockRejectedValue(error);

    await expect(engine.scan("/tmp/repo")).rejects.toThrow("network failure");
  });

  it("uses package info for description when details is missing", async () => {
    const output = {
      results: [
        {
          source: { path: "package.json" },
          packages: [
            {
              package: { name: "axios", version: "0.21.0", ecosystem: "npm" },
              vulnerabilities: [
                { id: "GHSA-xxxx", summary: "Axios SSRF" },
              ],
            },
          ],
        },
      ],
    };

    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(output),
    } as never);

    const findings = await engine.scan("/tmp/repo");
    expect(findings[0]!.description).toBe("Vulnerable package: axios@0.21.0");
  });
});
