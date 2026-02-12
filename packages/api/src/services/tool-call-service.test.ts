import { describe, it, expect, beforeEach } from "vitest";
import {
  logToolCall,
  listToolCalls,
  evaluateToolCall,
  registerTool,
  listTools,
  getToolStats,
  _resetForTesting,
} from "./tool-call-service.js";

describe("tool-call-service", () => {
  beforeEach(() => {
    _resetForTesting();
  });

  describe("logToolCall", () => {
    it("logs a tool call and returns it with an ID", () => {
      const call = logToolCall({
        agentId: "agent-001",
        toolName: "file_read",
        parameters: { path: "/etc/hosts" },
      });
      expect(call.id).toBeDefined();
      expect(call.agentId).toBe("agent-001");
      expect(call.toolName).toBe("file_read");
      expect(call.blocked).toBe(false);
      expect(call.riskScore).toBe(0);
    });

    it("logs a blocked tool call", () => {
      const call = logToolCall({
        agentId: "agent-001",
        toolName: "shell_exec",
        parameters: { command: "rm -rf /" },
        blocked: true,
        riskScore: 0.95,
        policyId: "policy-001",
      });
      expect(call.blocked).toBe(true);
      expect(call.riskScore).toBe(0.95);
      expect(call.policyId).toBe("policy-001");
    });

    it("logs a tool call with MCP server context", () => {
      const call = logToolCall({
        agentId: "agent-001",
        toolName: "db_query",
        parameters: { query: "SELECT 1" },
        mcpServer: "mcp-db-server",
        mcpServerVerified: true,
      });
      expect(call.mcpServer).toBe("mcp-db-server");
      expect(call.mcpServerVerified).toBe(true);
    });

    it("sets timestamp on log", () => {
      const call = logToolCall({
        agentId: "agent-001",
        toolName: "test",
        parameters: {},
      });
      expect(call.timestamp).toBeInstanceOf(Date);
    });
  });

  describe("listToolCalls", () => {
    it("returns all calls", () => {
      logToolCall({ agentId: "a1", toolName: "t1", parameters: {} });
      logToolCall({ agentId: "a2", toolName: "t2", parameters: {} });
      const result = listToolCalls();
      expect(result.total).toBe(2);
      expect(result.calls).toHaveLength(2);
    });

    it("filters by agentId", () => {
      logToolCall({ agentId: "a1", toolName: "t1", parameters: {} });
      logToolCall({ agentId: "a2", toolName: "t2", parameters: {} });
      const result = listToolCalls({ agentId: "a1" });
      expect(result.total).toBe(1);
      expect(result.calls[0]!.agentId).toBe("a1");
    });

    it("filters by toolName", () => {
      logToolCall({ agentId: "a1", toolName: "file_read", parameters: {} });
      logToolCall({ agentId: "a1", toolName: "shell_exec", parameters: {} });
      const result = listToolCalls({ toolName: "shell_exec" });
      expect(result.total).toBe(1);
    });

    it("filters by blocked status", () => {
      logToolCall({ agentId: "a1", toolName: "t1", parameters: {}, blocked: true });
      logToolCall({ agentId: "a1", toolName: "t2", parameters: {}, blocked: false });
      const result = listToolCalls({ blocked: true });
      expect(result.total).toBe(1);
      expect(result.calls[0]!.blocked).toBe(true);
    });

    it("filters by mcpServer", () => {
      logToolCall({ agentId: "a1", toolName: "t1", parameters: {}, mcpServer: "mcp-1" });
      logToolCall({ agentId: "a1", toolName: "t2", parameters: {} });
      const result = listToolCalls({ mcpServer: "mcp-1" });
      expect(result.total).toBe(1);
    });

    it("supports pagination", () => {
      for (let i = 0; i < 10; i++) {
        logToolCall({ agentId: "a1", toolName: `t${i}`, parameters: {} });
      }
      const page1 = listToolCalls({ limit: 3, offset: 0 });
      expect(page1.calls).toHaveLength(3);
      expect(page1.total).toBe(10);

      const page2 = listToolCalls({ limit: 3, offset: 3 });
      expect(page2.calls).toHaveLength(3);
    });

    it("returns empty list when no calls", () => {
      const result = listToolCalls();
      expect(result.total).toBe(0);
      expect(result.calls).toHaveLength(0);
    });
  });

  describe("evaluateToolCall", () => {
    it("returns moderate risk for unknown tool", () => {
      const result = evaluateToolCall({
        toolName: "unknown_tool",
        parameters: {},
        agentId: "a1",
      });
      expect(result.allowed).toBe(true);
      expect(result.riskScore).toBe(0.3);
    });

    it("allows safe registered tool", () => {
      registerTool({
        name: "file_read",
        description: "Read a file",
        riskLevel: "safe",
        requiredPermissions: [],
        parameterRules: [],
      });
      const result = evaluateToolCall({
        toolName: "file_read",
        parameters: {},
        agentId: "a1",
      });
      expect(result.allowed).toBe(true);
      expect(result.riskScore).toBe(0.1);
    });

    it("blocks critical risk tool", () => {
      registerTool({
        name: "rm_rf",
        description: "Delete everything",
        riskLevel: "critical",
        requiredPermissions: ["admin"],
        parameterRules: [],
      });
      const result = evaluateToolCall({
        toolName: "rm_rf",
        parameters: {},
        agentId: "a1",
      });
      expect(result.allowed).toBe(false);
      expect(result.riskScore).toBe(0.9);
    });

    it("detects path traversal", () => {
      registerTool({
        name: "file_read",
        description: "Read",
        riskLevel: "safe",
        requiredPermissions: [],
        parameterRules: [
          { paramName: "path", validation: "path_safe" },
        ],
      });
      const result = evaluateToolCall({
        toolName: "file_read",
        parameters: { path: "../../../etc/passwd" },
        agentId: "a1",
      });
      expect(result.allowed).toBe(false);
      expect(result.matchedRules).toContain("path_traversal:path");
    });

    it("detects SQL injection in parameters", () => {
      registerTool({
        name: "db_query",
        description: "Query DB",
        riskLevel: "moderate",
        requiredPermissions: [],
        parameterRules: [
          { paramName: "query", validation: "sql_safe" },
        ],
      });
      const result = evaluateToolCall({
        toolName: "db_query",
        parameters: { query: "1 OR 1=1; DROP TABLE users" },
        agentId: "a1",
      });
      expect(result.allowed).toBe(false);
      expect(result.matchedRules).toContain("sql_injection:query");
    });

    it("detects unsafe URLs", () => {
      registerTool({
        name: "fetch",
        description: "Fetch URL",
        riskLevel: "moderate",
        requiredPermissions: [],
        parameterRules: [
          { paramName: "url", validation: "url_safe" },
        ],
      });
      const result = evaluateToolCall({
        toolName: "fetch",
        parameters: { url: "javascript:alert(1)" },
        agentId: "a1",
      });
      expect(result.allowed).toBe(false);
      expect(result.matchedRules).toContain("unsafe_url:url");
    });

    it("detects shell characters", () => {
      registerTool({
        name: "run",
        description: "Run command",
        riskLevel: "dangerous",
        requiredPermissions: [],
        parameterRules: [
          { paramName: "cmd", validation: "no_shell_chars" },
        ],
      });
      const result = evaluateToolCall({
        toolName: "run",
        parameters: { cmd: "ls; rm -rf /" },
        agentId: "a1",
      });
      expect(result.allowed).toBe(false);
      expect(result.matchedRules).toContain("shell_chars:cmd");
    });

    it("validates regex patterns", () => {
      registerTool({
        name: "api_call",
        description: "Call API",
        riskLevel: "safe",
        requiredPermissions: [],
        parameterRules: [
          { paramName: "endpoint", validation: "regex", pattern: "^/api/v1/" },
        ],
      });
      const result = evaluateToolCall({
        toolName: "api_call",
        parameters: { endpoint: "/admin/secret" },
        agentId: "a1",
      });
      expect(result.allowed).toBe(false);
      expect(result.matchedRules).toContain("regex_fail:endpoint");
    });

    it("allows valid parameters", () => {
      registerTool({
        name: "file_read",
        description: "Read",
        riskLevel: "safe",
        requiredPermissions: [],
        parameterRules: [
          { paramName: "path", validation: "path_safe" },
        ],
      });
      const result = evaluateToolCall({
        toolName: "file_read",
        parameters: { path: "/home/user/file.txt" },
        agentId: "a1",
      });
      expect(result.allowed).toBe(true);
      expect(result.matchedRules).toHaveLength(0);
    });
  });

  describe("registerTool & listTools", () => {
    it("registers and lists tools", () => {
      registerTool({
        name: "tool_a",
        description: "Tool A",
        riskLevel: "safe",
        requiredPermissions: [],
        parameterRules: [],
      });
      registerTool({
        name: "tool_b",
        description: "Tool B",
        riskLevel: "dangerous",
        requiredPermissions: ["admin"],
        parameterRules: [],
      });
      const tools = listTools();
      expect(tools).toHaveLength(2);
      const names = tools.map((t) => t.name);
      expect(names).toContain("tool_a");
      expect(names).toContain("tool_b");
    });

    it("overwrites existing tool on re-register", () => {
      registerTool({
        name: "tool_a",
        description: "Old",
        riskLevel: "safe",
        requiredPermissions: [],
        parameterRules: [],
      });
      registerTool({
        name: "tool_a",
        description: "New",
        riskLevel: "dangerous",
        requiredPermissions: [],
        parameterRules: [],
      });
      const tools = listTools();
      expect(tools).toHaveLength(1);
      expect(tools[0]!.description).toBe("New");
      expect(tools[0]!.riskLevel).toBe("dangerous");
    });
  });

  describe("getToolStats", () => {
    it("returns empty stats when no calls", () => {
      const stats = getToolStats();
      expect(stats.totalCalls).toBe(0);
      expect(stats.blockedCalls).toBe(0);
      expect(stats.avgRiskScore).toBe(0);
    });

    it("calculates stats correctly", () => {
      logToolCall({ agentId: "a1", toolName: "t1", parameters: {}, riskScore: 0.2 });
      logToolCall({ agentId: "a1", toolName: "t1", parameters: {}, riskScore: 0.8, blocked: true });
      logToolCall({ agentId: "a2", toolName: "t2", parameters: {}, riskScore: 0.5 });

      const stats = getToolStats();
      expect(stats.totalCalls).toBe(3);
      expect(stats.blockedCalls).toBe(1);
      expect(stats.byTool.t1).toBe(2);
      expect(stats.byTool.t2).toBe(1);
      expect(stats.avgRiskScore).toBeCloseTo(0.5, 1);
    });

    it("filters stats by agentId", () => {
      logToolCall({ agentId: "a1", toolName: "t1", parameters: {} });
      logToolCall({ agentId: "a2", toolName: "t2", parameters: {} });

      const stats = getToolStats("a1");
      expect(stats.totalCalls).toBe(1);
      expect(stats.byTool.t1).toBe(1);
    });

    it("categorizes by risk level", () => {
      logToolCall({ agentId: "a1", toolName: "t1", parameters: {}, riskScore: 0.05 });
      logToolCall({ agentId: "a1", toolName: "t2", parameters: {}, riskScore: 0.5 });
      logToolCall({ agentId: "a1", toolName: "t3", parameters: {}, riskScore: 0.75 });
      logToolCall({ agentId: "a1", toolName: "t4", parameters: {}, riskScore: 0.95 });

      const stats = getToolStats();
      expect(stats.byRiskLevel.safe).toBe(1);
      expect(stats.byRiskLevel.moderate).toBe(1);
      expect(stats.byRiskLevel.dangerous).toBe(1);
      expect(stats.byRiskLevel.critical).toBe(1);
    });
  });
});
