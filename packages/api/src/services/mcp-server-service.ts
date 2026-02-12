import crypto from "node:crypto";
import type { McpServerDefinition, McpTrustLevel } from "@clawsec/shared";

// In-memory store (production would use DB)
const mcpServers: Map<string, McpServerDefinition> = new Map();

/** Register a new MCP server. */
export function registerServer(
  input: Omit<McpServerDefinition, "id">,
): McpServerDefinition {
  const id = crypto.randomUUID();
  const server: McpServerDefinition = { id, ...input };
  mcpServers.set(id, server);
  return server;
}

/** List all registered MCP servers. */
export function listServers(): McpServerDefinition[] {
  return Array.from(mcpServers.values());
}

/** Get a single MCP server by ID. */
export function getServer(id: string): McpServerDefinition | undefined {
  return mcpServers.get(id);
}

/** Update the trust level of an MCP server. */
export function updateTrustLevel(
  id: string,
  level: McpTrustLevel,
): McpServerDefinition | undefined {
  const server = mcpServers.get(id);
  if (!server) return undefined;
  server.trustLevel = level;
  server.verified = level === "trusted" || level === "verified";
  mcpServers.set(id, server);
  return server;
}

/** Trigger an audit for an MCP server (records audit timestamp). */
export function auditServer(
  id: string,
): McpServerDefinition | undefined {
  const server = mcpServers.get(id);
  if (!server) return undefined;
  server.lastAuditAt = new Date();
  mcpServers.set(id, server);
  return server;
}

/** Clear all data (for testing). */
export function _resetForTesting(): void {
  mcpServers.clear();
}
