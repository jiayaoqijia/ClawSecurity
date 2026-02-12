/** Risk level classification for a tool. */
export type ToolRiskLevel = "safe" | "moderate" | "dangerous" | "critical";

/** Trust level for an MCP server. */
export type McpTrustLevel = "trusted" | "verified" | "unknown" | "blocked";

/** Validation type for tool parameters. */
export type ToolParameterValidation =
  | "path_safe"
  | "sql_safe"
  | "url_safe"
  | "no_shell_chars"
  | "regex";

/** A recorded tool call from an agent. */
export interface ToolCall {
  id: string;
  agentId: string;
  toolName: string;
  parameters: Record<string, unknown>;
  result?: unknown;
  riskScore: number;
  timestamp: Date;
  blocked: boolean;
  policyId?: string;
  mcpServer?: string;
  mcpServerVerified?: boolean;
}

/** Definition of a registered tool with its security metadata. */
export interface ToolDefinition {
  name: string;
  description: string;
  riskLevel: ToolRiskLevel;
  requiredPermissions: string[];
  parameterRules: ToolParameterRule[];
  rateLimit?: { maxCalls: number; windowMs: number };
  owaspRisks?: string[];
}

/** Validation rule for a tool parameter. */
export interface ToolParameterRule {
  paramName: string;
  validation: ToolParameterValidation;
  pattern?: string;
}

/** MCP server registration and security metadata. */
export interface McpServerDefinition {
  id: string;
  name: string;
  url: string;
  verified: boolean;
  trustLevel: McpTrustLevel;
  allowedTools: string[];
  lastAuditAt?: Date;
}

/** Event emitted when a tool call is evaluated. */
export interface ToolCallEvent {
  toolCall: ToolCall;
  evaluation: {
    allowed: boolean;
    reason?: string;
    matchedRules: string[];
    riskScore: number;
  };
}

/** Aggregated tool call statistics. */
export interface ToolCallStats {
  totalCalls: number;
  blockedCalls: number;
  byTool: Record<string, number>;
  byRiskLevel: Record<ToolRiskLevel, number>;
  avgRiskScore: number;
}
