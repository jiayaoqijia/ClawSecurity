import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("execa", () => ({
  execa: vi.fn(),
}));

vi.mock("@clawsec/shared", () => {
  let counter = 0;
  return {
    generateId: vi.fn(() => `trivy-id-${counter++}`),
  };
});

const { execa } = await import("execa");
const { TrivyEngine } = await import("./trivy.js");

describe("TrivyEngine", () => {
  let engine: InstanceType<typeof TrivyEngine>;

  beforeEach(() => {
    vi.clearAllMocks();
    engine = new TrivyEngine();
  });

  it("has name 'trivy'", () => {
    expect(engine.name).toBe("trivy");
  });

  it("returns empty array when disabled via config", async () => {
    const result = await engine.scan("/tmp/repo", { enabled: false });
    expect(result).toEqual([]);
    expect(vi.mocked(execa)).not.toHaveBeenCalled();
  });

  it("parses vulnerability findings from Trivy JSON output", async () => {
    const trivyOutput = {
      Results: [
        {
          Target: "package-lock.json",
          Vulnerabilities: [
            {
              VulnerabilityID: "CVE-2023-1234",
              PkgName: "lodash",
              InstalledVersion: "4.17.20",
              FixedVersion: "4.17.21",
              Severity: "HIGH",
              Title: "Prototype pollution in lodash",
              Description: "lodash before 4.17.21 is vulnerable to prototype pollution.",
            },
          ],
        },
      ],
    };

    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(trivyOutput),
    } as never);

    const findings = await engine.scan("/tmp/repo");

    expect(findings).toHaveLength(1);
    expect(findings[0]!.engine).toBe("trivy");
    expect(findings[0]!.ruleId).toBe("CVE-2023-1234");
    expect(findings[0]!.severity).toBe("high");
    expect(findings[0]!.filePath).toBe("package-lock.json");
    expect(findings[0]!.title).toBe("Prototype pollution in lodash");
    expect(findings[0]!.fixAvailable).toBe(true);
  });

  it("parses misconfiguration findings", async () => {
    const trivyOutput = {
      Results: [
        {
          Target: "Dockerfile",
          Misconfigurations: [
            {
              ID: "DS002",
              Title: "Root user in Dockerfile",
              Description: "Running as root is a security risk.",
              Severity: "MEDIUM",
              Resolution: "Use non-root user",
            },
          ],
        },
      ],
    };

    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(trivyOutput),
    } as never);

    const findings = await engine.scan("/tmp/repo");

    expect(findings).toHaveLength(1);
    expect(findings[0]!.ruleId).toBe("DS002");
    expect(findings[0]!.severity).toBe("medium");
    expect(findings[0]!.title).toBe("Root user in Dockerfile");
    expect(findings[0]!.fixAvailable).toBe(true);
  });

  it("combines vulnerabilities and misconfigurations from multiple targets", async () => {
    const trivyOutput = {
      Results: [
        {
          Target: "package-lock.json",
          Vulnerabilities: [
            {
              VulnerabilityID: "CVE-2023-0001",
              PkgName: "express",
              InstalledVersion: "4.17.0",
              Severity: "CRITICAL",
              Title: "Critical express vuln",
              Description: "Critical vulnerability",
            },
          ],
        },
        {
          Target: "Dockerfile",
          Misconfigurations: [
            {
              ID: "DS001",
              Title: "Misconfig 1",
              Description: "Some misconfig",
              Severity: "LOW",
            },
          ],
        },
      ],
    };

    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(trivyOutput),
    } as never);

    const findings = await engine.scan("/tmp/repo");

    expect(findings).toHaveLength(2);
    expect(findings[0]!.severity).toBe("critical");
    expect(findings[1]!.severity).toBe("low");
    expect(findings[1]!.fixAvailable).toBe(false);
  });

  it("maps severity levels correctly", async () => {
    const trivyOutput = {
      Results: [
        {
          Target: "pkg.json",
          Vulnerabilities: [
            { VulnerabilityID: "V1", PkgName: "a", InstalledVersion: "1", Severity: "CRITICAL", Title: "t", Description: "d" },
            { VulnerabilityID: "V2", PkgName: "b", InstalledVersion: "1", Severity: "HIGH", Title: "t", Description: "d" },
            { VulnerabilityID: "V3", PkgName: "c", InstalledVersion: "1", Severity: "MEDIUM", Title: "t", Description: "d" },
            { VulnerabilityID: "V4", PkgName: "d", InstalledVersion: "1", Severity: "LOW", Title: "t", Description: "d" },
            { VulnerabilityID: "V5", PkgName: "e", InstalledVersion: "1", Severity: "UNKNOWN", Title: "t", Description: "d" },
          ],
        },
      ],
    };

    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(trivyOutput),
    } as never);

    const findings = await engine.scan("/tmp/repo");

    expect(findings[0]!.severity).toBe("critical");
    expect(findings[1]!.severity).toBe("high");
    expect(findings[2]!.severity).toBe("medium");
    expect(findings[3]!.severity).toBe("low");
    expect(findings[4]!.severity).toBe("low"); // UNKNOWN -> low
  });

  it("returns empty array when trivy is not installed (ENOENT)", async () => {
    const error = new Error("spawn trivy ENOENT");
    (error as NodeJS.ErrnoException).code = "ENOENT";
    vi.mocked(execa).mockRejectedValue(error);

    const findings = await engine.scan("/tmp/repo");
    expect(findings).toEqual([]);
  });

  it("parses findings from exit code 1 with valid stdout", async () => {
    const output = {
      Results: [
        {
          Target: "file.json",
          Vulnerabilities: [
            { VulnerabilityID: "CVE-X", PkgName: "pkg", InstalledVersion: "1", Severity: "HIGH", Title: "t", Description: "d" },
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
  });

  it("returns empty findings when Results is null", async () => {
    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify({}),
    } as never);

    const findings = await engine.scan("/tmp/repo");
    expect(findings).toEqual([]);
  });

  it("rethrows non-ENOENT errors without stdout", async () => {
    const error = new Error("permission denied");
    vi.mocked(execa).mockRejectedValue(error);

    await expect(engine.scan("/tmp/repo")).rejects.toThrow("permission denied");
  });

  it("builds description from package info when Description is missing", async () => {
    const output = {
      Results: [
        {
          Target: "pkg.json",
          Vulnerabilities: [
            {
              VulnerabilityID: "CVE-9999",
              PkgName: "foo",
              InstalledVersion: "1.0.0",
              FixedVersion: "1.0.1",
              Severity: "MEDIUM",
            },
          ],
        },
      ],
    };

    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(output),
    } as never);

    const findings = await engine.scan("/tmp/repo");
    expect(findings[0]!.description).toBe("foo@1.0.0 -> 1.0.1");
  });

  it("shows 'no fix' when FixedVersion is not available", async () => {
    const output = {
      Results: [
        {
          Target: "pkg.json",
          Vulnerabilities: [
            {
              VulnerabilityID: "CVE-0000",
              PkgName: "bar",
              InstalledVersion: "2.0.0",
              Severity: "LOW",
            },
          ],
        },
      ],
    };

    vi.mocked(execa).mockResolvedValue({
      stdout: JSON.stringify(output),
    } as never);

    const findings = await engine.scan("/tmp/repo");
    expect(findings[0]!.description).toBe("bar@2.0.0 -> no fix");
    expect(findings[0]!.fixAvailable).toBe(false);
  });
});
