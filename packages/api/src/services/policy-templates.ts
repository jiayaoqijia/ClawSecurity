import type { PolicyTemplate } from "@clawsec/shared";

/** Pre-built policy templates addressing OWASP Agentic Top 10 risks. */
export const POLICY_TEMPLATES: PolicyTemplate[] = [
  {
    id: "tmpl-block-prompt-injection",
    name: "Block prompt injection",
    description:
      "Detects agent goal hijack patterns in input content and triggers alert + sanitize actions. Addresses ASI01.",
    railType: "input",
    conditions: [
      { field: "event_type", operator: "equals", value: "prompt_injection" },
      { field: "risk_score", operator: "gt", value: 0.7 },
    ],
    actions: [
      { type: "alert", config: { severity: "critical" } },
      { type: "sanitize", config: { strategy: "strip_injection" } },
    ],
    owaspRisks: ["ASI01"],
  },
  {
    id: "tmpl-tool-rate-limiter",
    name: "Tool rate limiter",
    description:
      "Limits tool calls per agent to prevent abuse. Max N calls per minute. Addresses ASI02.",
    railType: "execution",
    conditions: [
      { field: "event_type", operator: "equals", value: "tool_call" },
    ],
    actions: [
      { type: "rate_limit", config: { maxCalls: 30, windowMs: 60_000 } },
    ],
    scope: { maxActionsPerMinute: 30 },
    owaspRisks: ["ASI02"],
  },
  {
    id: "tmpl-restrict-dangerous-tools",
    name: "Restrict dangerous tools",
    description:
      "Blocks execute_code and shell_exec unless the agent is explicitly whitelisted. Addresses ASI02/ASI05.",
    railType: "execution",
    conditions: [
      {
        field: "tool_name",
        operator: "in",
        value: ["execute_code", "shell_exec", "eval", "exec"],
      },
    ],
    actions: [
      { type: "alert", config: { severity: "high" } },
      { type: "kill", config: { reason: "Dangerous tool blocked" } },
    ],
    owaspRisks: ["ASI02", "ASI05"],
  },
  {
    id: "tmpl-dlp-secret-exfiltration",
    name: "DLP: prevent secret exfiltration",
    description:
      "Detects secrets (API keys, tokens, passwords) in agent output and sanitizes them. Addresses ASI01/ASI10.",
    railType: "output",
    conditions: [
      { field: "event_type", operator: "equals", value: "sensitive_data_leak" },
      { field: "content_match", operator: "matches", value: "(api[_-]?key|token|password|secret)" },
    ],
    actions: [
      { type: "sanitize", config: { strategy: "redact_secrets" } },
      { type: "alert", config: { severity: "high" } },
    ],
    owaspRisks: ["ASI01", "ASI10"],
  },
  {
    id: "tmpl-autonomy-guard",
    name: "Autonomy guard",
    description:
      "Enforces max actions per minute and requires human approval for critical operations. Addresses ASI07.",
    railType: "execution",
    conditions: [
      { field: "event_type", operator: "equals", value: "autonomy_limit" },
      { field: "risk_score", operator: "gt", value: 0.8 },
    ],
    actions: [
      { type: "suspend", config: { reason: "Autonomy limit reached — human approval required" } },
      { type: "notify", config: { channel: "human_review" } },
    ],
    scope: { maxActionsPerMinute: 10 },
    owaspRisks: ["ASI07"],
  },
  {
    id: "tmpl-supply-chain-unverified-skills",
    name: "Supply chain: block unverified skills",
    description:
      "Only allows trusted/verified skills to execute. Blocks unknown skill sources. Addresses ASI04.",
    railType: "execution",
    conditions: [
      { field: "event_type", operator: "equals", value: "skill_load" },
      { field: "mcp_server", operator: "not_in", value: ["verified", "trusted"] },
    ],
    actions: [
      { type: "quarantine", config: { reason: "Unverified skill blocked" } },
      { type: "alert", config: { severity: "high" } },
    ],
    owaspRisks: ["ASI04"],
  },
];

export function getTemplates(): PolicyTemplate[] {
  return POLICY_TEMPLATES;
}
