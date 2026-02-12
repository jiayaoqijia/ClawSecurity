/** Rail type inspired by NeMo Guardrails' programmable rails. */
export type PolicyRailType =
  | "input"
  | "output"
  | "execution"
  | "network"
  | "filesystem";

/** Fields that policy conditions can match against. */
export type PolicyConditionField =
  | "event_type"
  | "severity"
  | "process_name"
  | "file_path"
  | "network_dest"
  | "content_match"
  | "risk_score"
  | "tool_name"
  | "agent_id"
  | "mcp_server";

/** Operators for condition matching. */
export type PolicyConditionOperator =
  | "equals"
  | "contains"
  | "matches"
  | "gt"
  | "lt"
  | "in"
  | "not_in";

/** A single condition in a policy rule (AND logic within a policy). */
export interface PolicyCondition {
  field: PolicyConditionField;
  operator: PolicyConditionOperator;
  value: string | number | string[];
}

/** Action types that can be triggered when a policy matches. */
export type PolicyActionType =
  | "log"
  | "notify"
  | "alert"
  | "suspend"
  | "kill"
  | "quarantine"
  | "block_network"
  | "webhook"
  | "sanitize"
  | "rate_limit";

/** An action to execute when a policy matches. */
export interface PolicyAction {
  type: PolicyActionType;
  config?: Record<string, unknown>;
}

/** Scope constraints for a policy (attribute-based access controls). */
export interface PolicyScope {
  agents?: string[];
  directories?: string[];
  users?: string[];
  /** ASI07: max actions per minute for autonomy limits. */
  maxActionsPerMinute?: number;
  allowedTools?: string[];
}

/** A configurable policy rule with OWASP Agentic Top 10 mapping. */
export interface Policy {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  priority: number;
  railType: PolicyRailType;
  conditions: PolicyCondition[];
  actions: PolicyAction[];
  scope?: PolicyScope;
  /** OWASP Agentic Top 10 risk IDs (e.g. ["ASI01", "ASI02"]). */
  owaspRisks?: string[];
  createdAt: string;
  updatedAt: string;
}

/** Pre-built policy template for common security scenarios. */
export interface PolicyTemplate {
  id: string;
  name: string;
  description: string;
  railType: PolicyRailType;
  conditions: PolicyCondition[];
  actions: PolicyAction[];
  scope?: PolicyScope;
  owaspRisks: string[];
}

/** Event payload for policy evaluation. */
export interface PolicyEvent {
  event_type?: string;
  severity?: string;
  process_name?: string;
  file_path?: string;
  network_dest?: string;
  content_match?: string;
  risk_score?: number;
  tool_name?: string;
  agent_id?: string;
  mcp_server?: string;
  [key: string]: unknown;
}

/** Result of evaluating an event against the policy engine. */
export interface PolicyEvaluationResult {
  matched: boolean;
  policy: Policy | null;
  actions: PolicyAction[];
  railType: PolicyRailType | null;
}
