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
      capabilities: ["security-scan", "security-fix", "security-report"],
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
});
