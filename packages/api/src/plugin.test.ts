import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Mock scan-service
const mockCreateScan = vi.fn();
const mockGetScan = vi.fn();
vi.mock("./services/scan-service.js", () => ({
  createScan: (...args: unknown[]) => mockCreateScan(...args),
  getScan: (...args: unknown[]) => mockGetScan(...args),
}));

// Mock fix-service
const mockGetFixPreview = vi.fn();
vi.mock("./services/fix-service.js", () => ({
  getFixPreview: (...args: unknown[]) => mockGetFixPreview(...args),
}));

// Mock report-service
const mockGenerateJsonReport = vi.fn();
const mockGenerateMarkdownReport = vi.fn();
vi.mock("./services/report-service.js", () => ({
  generateJsonReport: (...args: unknown[]) => mockGenerateJsonReport(...args),
  generateMarkdownReport: (...args: unknown[]) => mockGenerateMarkdownReport(...args),
}));

// Mock @clawsec/shared
vi.mock("@clawsec/shared", () => ({
  generateId: vi.fn(() => "test-uuid-1234"),
}));

import {
  register,
  scanCapability,
  fixCapability,
  reportCapability,
  type PluginApi,
} from "./plugin.js";

function createMockApi(): PluginApi & {
  commands: Array<{ name: string; description: string; handler: (ctx: { args?: string }) => unknown }>;
} {
  const commands: Array<{ name: string; description: string; handler: (ctx: { args?: string }) => unknown }> = [];
  return {
    id: "test-plugin",
    name: "test",
    version: "1.0.0",
    description: "Test plugin API",
    registerTool: vi.fn(),
    registerCommand: vi.fn((cmd) => commands.push(cmd)),
    registerHttpRoute: vi.fn(),
    commands,
  };
}

describe("plugin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("register returns plugin metadata", () => {
    const api = createMockApi();
    const metadata = register(api);

    expect(metadata).toEqual({
      name: "clawsecurity",
      version: "0.1.0",
      description: "Security scanning and remediation for OpenClaw agents",
      capabilities: ["security-scan", "security-fix", "security-report", "sensitive-data-detection", "agent-monitoring"],
    });
  });

  it("register registers scan, fix, and report commands", () => {
    const api = createMockApi();
    register(api);

    expect(api.registerCommand).toHaveBeenCalledTimes(3);
    const names = api.commands.map((c) => c.name);
    expect(names).toContain("clawsec-scan");
    expect(names).toContain("clawsec-fix");
    expect(names).toContain("clawsec-report");
  });

  it("scanCapability calls createScan service", async () => {
    mockCreateScan.mockResolvedValue({
      id: "scan-abc",
      status: "queued",
      repoUrl: "https://github.com/test/repo",
    });

    const result = await scanCapability({
      repoUrl: "https://github.com/test/repo",
    });

    expect(mockCreateScan).toHaveBeenCalledWith("https://github.com/test/repo");
    expect(result.scanId).toBe("scan-abc");
    expect(result.status).toBe("queued");
    expect(result.findingsCount).toBe(0);
  });

  it("fixCapability calls getFixPreview service", async () => {
    mockGetFixPreview.mockResolvedValue({
      findingId: "finding-123",
      fixId: "fix-xyz",
      redactedPatch: "--- a/f.ts\n+++ b/f.ts",
      locCount: 10,
      priceCents: 10,
      currency: "usd",
    });

    const result = await fixCapability({ findingId: "finding-123" });

    expect(mockGetFixPreview).toHaveBeenCalledWith("finding-123");
    expect(result.fixId).toBe("fix-xyz");
    expect(result.patchPreview).toBe("--- a/f.ts\n+++ b/f.ts");
    expect(result.locCount).toBe(10);
    expect(result.priceCents).toBe(10);
  });

  it("fixCapability throws when finding not found", async () => {
    mockGetFixPreview.mockResolvedValue(null);

    await expect(fixCapability({ findingId: "nonexistent" })).rejects.toThrow(
      "Finding not found: nonexistent",
    );
  });

  it("reportCapability generates JSON report via report service", async () => {
    mockGenerateJsonReport.mockResolvedValue({
      scanId: "scan-456",
      findings: [{ id: "f1" }],
      summary: { total: 1 },
    });

    const result = await reportCapability({ scanId: "scan-456" });

    expect(mockGenerateJsonReport).toHaveBeenCalledWith("scan-456");
    expect(result.reportId).toBe("test-uuid-1234");
    expect(result.format).toBe("json");
    const parsed = JSON.parse(result.content);
    expect(parsed.scanId).toBe("scan-456");
    expect(parsed.findings).toHaveLength(1);
  });

  it("reportCapability generates markdown report via report service", async () => {
    mockGenerateMarkdownReport.mockResolvedValue(
      "# ClawSecurity Report\n\n**Repository:** https://github.com/test",
    );

    const result = await reportCapability({
      scanId: "scan-789",
      format: "markdown",
    });

    expect(mockGenerateMarkdownReport).toHaveBeenCalledWith("scan-789");
    expect(result.format).toBe("markdown");
    expect(result.content).toContain("# ClawSecurity Report");
  });

  it("reportCapability falls back when scan not found", async () => {
    mockGenerateJsonReport.mockResolvedValue(null);

    const result = await reportCapability({ scanId: "missing-scan" });

    expect(result.format).toBe("json");
    const parsed = JSON.parse(result.content);
    expect(parsed.scanId).toBe("missing-scan");
    expect(parsed.findings).toEqual([]);
  });

  it("reportCapability generates SARIF format", async () => {
    mockGenerateJsonReport.mockResolvedValue({
      scanId: "scan-sarif",
      findings: [],
      summary: { total: 0 },
    });

    const result = await reportCapability({
      scanId: "scan-sarif",
      format: "sarif",
    });

    expect(result.format).toBe("sarif");
    const parsed = JSON.parse(result.content);
    expect(parsed.version).toBe("2.1.0");
    expect(parsed.runs).toHaveLength(1);
  });

  it("plugin manifest matches metadata", () => {
    const manifestPath = resolve(
      import.meta.dirname ?? ".",
      "../../../openclaw.plugin.json",
    );
    const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));
    const api = createMockApi();
    const metadata = register(api);

    expect(manifest.name).toBe(metadata.name);
    expect(manifest.version).toBe(metadata.version);
    expect(manifest.description).toBe(metadata.description);
    expect(manifest.capabilities).toEqual(metadata.capabilities);
    expect(manifest.entry).toBe("packages/api/src/plugin.ts");
  });

  describe("manifest validation", () => {
    it("manifest has all required fields", () => {
      const manifestPath = resolve(
        import.meta.dirname ?? ".",
        "../../../openclaw.plugin.json",
      );
      const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));

      expect(manifest).toHaveProperty("name");
      expect(manifest).toHaveProperty("version");
      expect(manifest).toHaveProperty("description");
      expect(manifest).toHaveProperty("entry");
      expect(manifest).toHaveProperty("capabilities");
    });

    it("manifest name is a non-empty string", () => {
      const manifestPath = resolve(
        import.meta.dirname ?? ".",
        "../../../openclaw.plugin.json",
      );
      const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));

      expect(typeof manifest.name).toBe("string");
      expect(manifest.name.length).toBeGreaterThan(0);
    });

    it("manifest version follows semver format", () => {
      const manifestPath = resolve(
        import.meta.dirname ?? ".",
        "../../../openclaw.plugin.json",
      );
      const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));

      expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
    });

    it("manifest capabilities is a non-empty array of strings", () => {
      const manifestPath = resolve(
        import.meta.dirname ?? ".",
        "../../../openclaw.plugin.json",
      );
      const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));

      expect(Array.isArray(manifest.capabilities)).toBe(true);
      expect(manifest.capabilities.length).toBeGreaterThan(0);
      for (const cap of manifest.capabilities) {
        expect(typeof cap).toBe("string");
      }
    });

    it("manifest entry points to a .ts file", () => {
      const manifestPath = resolve(
        import.meta.dirname ?? ".",
        "../../../openclaw.plugin.json",
      );
      const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));

      expect(manifest.entry).toMatch(/\.ts$/);
    });
  });

  describe("error handling for invalid inputs", () => {
    it("scanCapability propagates service errors", async () => {
      mockCreateScan.mockRejectedValue(new Error("Database unavailable"));

      await expect(
        scanCapability({ repoUrl: "https://github.com/test/repo" }),
      ).rejects.toThrow("Database unavailable");
    });

    it("fixCapability returns usage text for empty findingId via command", async () => {
      const api = createMockApi();
      register(api);

      const fixCmd = api.commands.find((c) => c.name === "clawsec-fix");
      expect(fixCmd).toBeDefined();

      const result = await fixCmd!.handler({ args: "" });
      expect(result).toEqual({ text: "Usage: /clawsec-fix <finding-id>" });
    });

    it("fixCapability returns usage text for undefined args via command", async () => {
      const api = createMockApi();
      register(api);

      const fixCmd = api.commands.find((c) => c.name === "clawsec-fix");
      const result = await fixCmd!.handler({ args: undefined });
      expect(result).toEqual({ text: "Usage: /clawsec-fix <finding-id>" });
    });

    it("reportCapability returns usage text for empty scanId via command", async () => {
      const api = createMockApi();
      register(api);

      const reportCmd = api.commands.find((c) => c.name === "clawsec-report");
      expect(reportCmd).toBeDefined();

      const result = await reportCmd!.handler({ args: "" });
      expect(result).toEqual({ text: "Usage: /clawsec-report <scan-id>" });
    });

    it("scanCapability uses default URL when args are empty via command", async () => {
      mockCreateScan.mockResolvedValue({
        id: "scan-default",
        status: "queued",
        repoUrl: "https://github.com/example/repo",
      });

      const api = createMockApi();
      register(api);

      const scanCmd = api.commands.find((c) => c.name === "clawsec-scan");
      const result = await scanCmd!.handler({ args: "" });

      expect(mockCreateScan).toHaveBeenCalledWith("https://github.com/example/repo");
      expect(result).toEqual({ text: "Scan queued: scan-default" });
    });

    it("scanCapability trims whitespace from args", async () => {
      mockCreateScan.mockResolvedValue({
        id: "scan-trimmed",
        status: "queued",
        repoUrl: "https://github.com/test/repo",
      });

      const api = createMockApi();
      register(api);

      const scanCmd = api.commands.find((c) => c.name === "clawsec-scan");
      await scanCmd!.handler({ args: "  https://github.com/test/repo  " });

      expect(mockCreateScan).toHaveBeenCalledWith("https://github.com/test/repo");
    });
  });

  describe("missing findings edge cases", () => {
    it("fixCapability throws descriptive error with the finding ID", async () => {
      mockGetFixPreview.mockResolvedValue(null);

      await expect(
        fixCapability({ findingId: "missing-finding-abc" }),
      ).rejects.toThrow("Finding not found: missing-finding-abc");
    });

    it("fixCapability propagates service errors", async () => {
      mockGetFixPreview.mockRejectedValue(new Error("Service timeout"));

      await expect(
        fixCapability({ findingId: "finding-123" }),
      ).rejects.toThrow("Service timeout");
    });
  });

  describe("unknown report formats", () => {
    it("reportCapability defaults to JSON for unspecified format", async () => {
      mockGenerateJsonReport.mockResolvedValue({
        scanId: "scan-default-fmt",
        findings: [],
        summary: { total: 0 },
      });

      const result = await reportCapability({ scanId: "scan-default-fmt" });

      expect(result.format).toBe("json");
      expect(mockGenerateJsonReport).toHaveBeenCalledWith("scan-default-fmt");
    });

    it("reportCapability falls back to json branch for unknown format values", async () => {
      mockGenerateJsonReport.mockResolvedValue({
        scanId: "scan-unknown-fmt",
        findings: [{ id: "f1" }],
        summary: { total: 1 },
      });

      // Cast to bypass TypeScript type restriction for testing the runtime behavior
      const result = await reportCapability({
        scanId: "scan-unknown-fmt",
        format: "csv" as "json",
      });

      // The else branch handles any non-markdown, non-sarif format as JSON
      expect(result.format).toBe("csv");
      const parsed = JSON.parse(result.content);
      expect(parsed.scanId).toBe("scan-unknown-fmt");
    });

    it("reportCapability handles null markdown report gracefully", async () => {
      mockGenerateMarkdownReport.mockResolvedValue(null);

      const result = await reportCapability({
        scanId: "scan-no-md",
        format: "markdown",
      });

      expect(result.format).toBe("markdown");
      expect(result.content).toContain("Scan not found");
      expect(result.content).toContain("scan-no-md");
    });

    it("reportCapability SARIF format has empty runs for missing scan", async () => {
      mockGenerateJsonReport.mockResolvedValue(null);

      const result = await reportCapability({
        scanId: "scan-no-sarif",
        format: "sarif",
      });

      expect(result.format).toBe("sarif");
      const parsed = JSON.parse(result.content);
      expect(parsed.version).toBe("2.1.0");
      expect(parsed.runs).toEqual([]);
    });

    it("reportCapability SARIF wraps the JSON report data in runs", async () => {
      mockGenerateJsonReport.mockResolvedValue({
        scanId: "scan-sarif-data",
        findings: [{ id: "f1", severity: "high" }],
        summary: { total: 1, high: 1 },
      });

      const result = await reportCapability({
        scanId: "scan-sarif-data",
        format: "sarif",
      });

      const parsed = JSON.parse(result.content);
      expect(parsed.runs).toHaveLength(1);
      expect(parsed.runs[0].scanId).toBe("scan-sarif-data");
      expect(parsed.runs[0].findings).toHaveLength(1);
    });
  });

  describe("register with minimal API", () => {
    it("register works without registerCommand method", () => {
      const api: PluginApi = {
        id: "minimal-plugin",
        name: "minimal",
      };

      const metadata = register(api);

      expect(metadata.name).toBe("clawsecurity");
      expect(metadata.capabilities).toHaveLength(5);
    });

    it("register works with undefined registerCommand", () => {
      const api: PluginApi = {
        id: "no-cmd-plugin",
        name: "no-cmd",
        registerCommand: undefined,
      };

      const metadata = register(api);
      expect(metadata).toBeDefined();
      expect(metadata.name).toBe("clawsecurity");
    });
  });
});
