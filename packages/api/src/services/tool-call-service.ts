import crypto from "node:crypto";
import type {
  ToolCall,
  ToolDefinition,
  ToolCallStats,
  ToolCallEvent,
  ToolRiskLevel,
} from "@clawsec/shared";

// In-memory stores (production would use DB)
const toolCalls: ToolCall[] = [];
const toolRegistry: Map<string, ToolDefinition> = new Map();

export interface LogToolCallInput {
  agentId: string;
  toolName: string;
  parameters: Record<string, unknown>;
  result?: unknown;
  riskScore?: number;
  blocked?: boolean;
  policyId?: string;
  mcpServer?: string;
  mcpServerVerified?: boolean;
}

export interface ToolCallFilters {
  agentId?: string;
  toolName?: string;
  mcpServer?: string;
  blocked?: boolean;
  limit?: number;
  offset?: number;
}

/** Record a tool call. */
export function logToolCall(input: LogToolCallInput): ToolCall {
  const call: ToolCall = {
    id: crypto.randomUUID(),
    agentId: input.agentId,
    toolName: input.toolName,
    parameters: input.parameters,
    result: input.result,
    riskScore: input.riskScore ?? 0,
    timestamp: new Date(),
    blocked: input.blocked ?? false,
    policyId: input.policyId,
    mcpServer: input.mcpServer,
    mcpServerVerified: input.mcpServerVerified,
  };
  toolCalls.push(call);
  return call;
}

/** Query tool call history with filters. */
export function listToolCalls(
  filters?: ToolCallFilters,
): { calls: ToolCall[]; total: number } {
  let results = [...toolCalls];

  if (filters?.agentId) {
    results = results.filter((c) => c.agentId === filters.agentId);
  }
  if (filters?.toolName) {
    results = results.filter((c) => c.toolName === filters.toolName);
  }
  if (filters?.mcpServer) {
    results = results.filter((c) => c.mcpServer === filters.mcpServer);
  }
  if (filters?.blocked !== undefined) {
    results = results.filter((c) => c.blocked === filters.blocked);
  }

  const total = results.length;

  // Sort newest first
  results.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );

  const offset = filters?.offset ?? 0;
  const limit = filters?.limit ?? 50;
  results = results.slice(offset, offset + limit);

  return { calls: results, total };
}

/** Evaluate whether a tool call should be allowed based on registry and policies. */
export function evaluateToolCall(input: {
  toolName: string;
  parameters: Record<string, unknown>;
  agentId: string;
  mcpServer?: string;
}): ToolCallEvent["evaluation"] {
  const definition = toolRegistry.get(input.toolName);
  const matchedRules: string[] = [];
  let riskScore = 0;

  if (!definition) {
    // Unknown tool - moderate risk by default
    return {
      allowed: true,
      reason: "Tool not in registry - no policy applied",
      matchedRules: [],
      riskScore: 0.3,
    };
  }

  // Assign risk score based on tool risk level
  const riskLevelScores: Record<ToolRiskLevel, number> = {
    safe: 0.1,
    moderate: 0.4,
    dangerous: 0.7,
    critical: 0.9,
  };
  riskScore = riskLevelScores[definition.riskLevel];

  // Validate parameters
  for (const rule of definition.parameterRules) {
    const paramValue = input.parameters[rule.paramName];
    if (paramValue === undefined) continue;

    const strValue = String(paramValue);
    let violation = false;

    switch (rule.validation) {
      case "path_safe":
        if (/\.\.\/|\.\.\\/.test(strValue)) {
          violation = true;
          matchedRules.push(`path_traversal:${rule.paramName}`);
        }
        break;
      case "sql_safe":
        if (/['";]|--|\bOR\b|\bUNION\b/i.test(strValue)) {
          violation = true;
          matchedRules.push(`sql_injection:${rule.paramName}`);
        }
        break;
      case "url_safe":
        if (/javascript:|data:|file:/i.test(strValue)) {
          violation = true;
          matchedRules.push(`unsafe_url:${rule.paramName}`);
        }
        break;
      case "no_shell_chars":
        if (/[;&|`$()]/.test(strValue)) {
          violation = true;
          matchedRules.push(`shell_chars:${rule.paramName}`);
        }
        break;
      case "regex":
        if (rule.pattern) {
          const re = new RegExp(rule.pattern);
          if (!re.test(strValue)) {
            violation = true;
            matchedRules.push(`regex_fail:${rule.paramName}`);
          }
        }
        break;
    }

    if (violation) {
      riskScore = Math.min(riskScore + 0.2, 1.0);
    }
  }

  const blocked = matchedRules.length > 0 || definition.riskLevel === "critical";

  return {
    allowed: !blocked,
    reason: blocked
      ? `Blocked: ${matchedRules.join(", ") || "critical risk level"}`
      : "Allowed",
    matchedRules,
    riskScore,
  };
}

/** Register a tool definition. */
export function registerTool(definition: ToolDefinition): ToolDefinition {
  toolRegistry.set(definition.name, definition);
  return definition;
}

/** List all registered tools. */
export function listTools(): ToolDefinition[] {
  return Array.from(toolRegistry.values());
}

/** Get aggregated tool call statistics. */
export function getToolStats(agentId?: string): ToolCallStats {
  let calls = [...toolCalls];
  if (agentId) {
    calls = calls.filter((c) => c.agentId === agentId);
  }

  const byTool: Record<string, number> = {};
  const byRiskLevel: Record<ToolRiskLevel, number> = {
    safe: 0,
    moderate: 0,
    dangerous: 0,
    critical: 0,
  };
  let totalRisk = 0;
  let blockedCount = 0;

  for (const call of calls) {
    byTool[call.toolName] = (byTool[call.toolName] ?? 0) + 1;
    totalRisk += call.riskScore;
    if (call.blocked) blockedCount++;

    // Map risk score to level bucket
    if (call.riskScore >= 0.9) byRiskLevel.critical++;
    else if (call.riskScore >= 0.7) byRiskLevel.dangerous++;
    else if (call.riskScore >= 0.4) byRiskLevel.moderate++;
    else byRiskLevel.safe++;
  }

  return {
    totalCalls: calls.length,
    blockedCalls: blockedCount,
    byTool,
    byRiskLevel,
    avgRiskScore: calls.length > 0 ? totalRisk / calls.length : 0,
  };
}

/** Clear all data (for testing). */
export function _resetForTesting(): void {
  toolCalls.length = 0;
  toolRegistry.clear();
}
