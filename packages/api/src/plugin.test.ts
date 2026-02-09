import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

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

  it("scanCapability returns queued scan result", async () => {
    const result = await scanCapability({
      repoUrl: "https://github.com/test/repo",
    });

    expect(result.scanId).toBe("test-uuid-1234");
    expect(result.status).toBe("queued");
    expect(result.findingsCount).toBe(0);
  });

  it("fixCapability returns fix with patch preview", async () => {
    const result = await fixCapability({ findingId: "finding-123" });

    expect(result.fixId).toBe("test-uuid-1234");
    expect(result.patchPreview).toContain("---");
    expect(result.patchPreview).toContain("+++");
    expect(result.locCount).toBe(1);
    expect(result.priceCents).toBe(1);
  });

  it("reportCapability generates JSON report by default", async () => {
    const result = await reportCapability({ scanId: "scan-456" });

    expect(result.reportId).toBe("test-uuid-1234");
    expect(result.format).toBe("json");
    const parsed = JSON.parse(result.content);
    expect(parsed.scanId).toBe("scan-456");
    expect(parsed.findings).toEqual([]);
  });

  it("reportCapability generates markdown report", async () => {
    const result = await reportCapability({
      scanId: "scan-789",
      format: "markdown",
    });

    expect(result.format).toBe("markdown");
    expect(result.content).toContain("# Security Report");
    expect(result.content).toContain("scan-789");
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
