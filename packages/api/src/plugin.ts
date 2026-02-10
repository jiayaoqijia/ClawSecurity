/**
 * OpenClaw plugin integration for ClawSecurity.
 *
 * Exposes security scanning, fix generation, and reporting capabilities
 * to the OpenClaw agent platform via its plugin API.
 */

import { createScan } from "./services/scan-service.js";
import { getFixPreview } from "./services/fix-service.js";
import {
  generateJsonReport,
  generateMarkdownReport,
} from "./services/report-service.js";

export interface PluginApi {
  id: string;
  name: string;
  version?: string;
  description?: string;
  registerTool?: (tool: unknown) => void;
  registerCommand?: (command: unknown) => void;
  registerHttpRoute?: (params: { path: string; handler: unknown }) => void;
}

export interface PluginMetadata {
  name: string;
  version: string;
  description: string;
  capabilities: string[];
}

export interface ScanCapabilityInput {
  repoUrl: string;
  engines?: string[];
}

export interface ScanCapabilityResult {
  scanId: string;
  status: string;
  findingsCount: number;
}

export interface FixCapabilityInput {
  findingId: string;
}

export interface FixCapabilityResult {
  fixId: string;
  patchPreview: string;
  locCount: number;
  priceCents: number;
}

export interface ReportCapabilityInput {
  scanId: string;
  format?: "json" | "markdown" | "sarif";
}

export interface ReportCapabilityResult {
  reportId: string;
  format: string;
  content: string;
}

const PLUGIN_METADATA: PluginMetadata = {
  name: "clawsecurity",
  version: "0.1.0",
  description: "Security scanning and remediation for OpenClaw agents",
  capabilities: ["security-scan", "security-fix", "security-report", "sensitive-data-detection", "agent-monitoring"],
};

/**
 * Trigger a security scan on a repository via the scan service.
 */
export async function scanCapability(
  input: ScanCapabilityInput,
): Promise<ScanCapabilityResult> {
  const scan = await createScan(input.repoUrl);
  return {
    scanId: scan.id,
    status: scan.status,
    findingsCount: 0,
  };
}

/**
 * Generate a remediation patch for a finding via the fix service.
 */
export async function fixCapability(
  input: FixCapabilityInput,
): Promise<FixCapabilityResult> {
  const preview = await getFixPreview(input.findingId);
  if (!preview) {
    throw new Error(`Finding not found: ${input.findingId}`);
  }
  return {
    fixId: preview.fixId,
    patchPreview: preview.redactedPatch,
    locCount: preview.locCount,
    priceCents: preview.priceCents,
  };
}

/**
 * Generate a security report for a completed scan via the report service.
 */
export async function reportCapability(
  input: ReportCapabilityInput,
): Promise<ReportCapabilityResult> {
  const { generateId } = await import("@clawsec/shared");
  const reportId = generateId();
  const format = input.format ?? "json";

  let content: string;
  if (format === "markdown") {
    const md = await generateMarkdownReport(input.scanId);
    content = md ?? `# Security Report\n\nScan: ${input.scanId}\n\nScan not found.`;
  } else if (format === "sarif") {
    // SARIF wraps the JSON report data
    const data = await generateJsonReport(input.scanId);
    content = JSON.stringify({
      version: "2.1.0",
      $schema: "https://json.schemastore.org/sarif-2.1.0",
      runs: data ? [data] : [],
    });
  } else {
    const data = await generateJsonReport(input.scanId);
    content = JSON.stringify(data ?? { scanId: input.scanId, findings: [], summary: {} });
  }

  return { reportId, format, content };
}

/**
 * Register the ClawSecurity plugin with an OpenClaw plugin API.
 * Returns plugin metadata after registration.
 */
export function register(api: PluginApi): PluginMetadata {
  if (api.registerCommand) {
    api.registerCommand({
      name: "clawsec-scan",
      description: "Run a ClawSecurity scan on a repository",
      handler: async (ctx: { args?: string }) => {
        const repoUrl = ctx.args?.trim() || "https://github.com/example/repo";
        const result = await scanCapability({ repoUrl });
        return { text: `Scan queued: ${result.scanId}` };
      },
    });

    api.registerCommand({
      name: "clawsec-fix",
      description: "Generate a fix for a security finding",
      handler: async (ctx: { args?: string }) => {
        const findingId = ctx.args?.trim() || "";
        if (!findingId) {
          return { text: "Usage: /clawsec-fix <finding-id>" };
        }
        const result = await fixCapability({ findingId });
        return { text: `Fix generated: ${result.fixId} (${result.locCount} LOC, $${(result.priceCents / 100).toFixed(2)})` };
      },
    });

    api.registerCommand({
      name: "clawsec-report",
      description: "Generate a security report for a scan",
      handler: async (ctx: { args?: string }) => {
        const scanId = ctx.args?.trim() || "";
        if (!scanId) {
          return { text: "Usage: /clawsec-report <scan-id>" };
        }
        const result = await reportCapability({ scanId });
        return { text: result.content };
      },
    });
  }

  return PLUGIN_METADATA;
}
