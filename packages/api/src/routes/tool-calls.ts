import { Hono } from "hono";
import {
  logToolCall,
  listToolCalls,
  evaluateToolCall,
  registerTool,
  listTools,
  getToolStats,
} from "../services/tool-call-service.js";

const toolCallRoutes = new Hono();

const VALID_RISK_LEVELS = new Set(["safe", "moderate", "dangerous", "critical"]);
const VALID_VALIDATIONS = new Set([
  "path_safe",
  "sql_safe",
  "url_safe",
  "no_shell_chars",
  "regex",
]);

// POST /calls - Log a tool call
toolCallRoutes.post("/calls", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const body = await c.req.json<{
    agentId?: string;
    toolName?: string;
    parameters?: Record<string, unknown>;
    result?: unknown;
    riskScore?: number;
    blocked?: boolean;
    policyId?: string;
    mcpServer?: string;
    mcpServerVerified?: boolean;
  }>();

  if (!body.agentId || typeof body.agentId !== "string") {
    return c.json({ error: "agentId is required", status: 400 }, 400);
  }
  if (!body.toolName || typeof body.toolName !== "string") {
    return c.json({ error: "toolName is required", status: 400 }, 400);
  }
  if (!body.parameters || typeof body.parameters !== "object") {
    return c.json({ error: "parameters is required and must be an object", status: 400 }, 400);
  }

  const call = logToolCall({
    agentId: body.agentId,
    toolName: body.toolName,
    parameters: body.parameters,
    result: body.result,
    riskScore: body.riskScore,
    blocked: body.blocked,
    policyId: body.policyId,
    mcpServer: body.mcpServer,
    mcpServerVerified: body.mcpServerVerified,
  });

  return c.json(call, 201);
});

// GET /calls - Query tool call history
toolCallRoutes.get("/calls", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const agentId = c.req.query("agentId");
  const toolName = c.req.query("toolName");
  const mcpServer = c.req.query("mcpServer");
  const blocked = c.req.query("blocked");
  const limit = c.req.query("limit") ? parseInt(c.req.query("limit")!, 10) : undefined;
  const offset = c.req.query("offset") ? parseInt(c.req.query("offset")!, 10) : undefined;

  const result = listToolCalls({
    agentId: agentId ?? undefined,
    toolName: toolName ?? undefined,
    mcpServer: mcpServer ?? undefined,
    blocked: blocked !== undefined ? blocked === "true" : undefined,
    limit,
    offset,
  });

  return c.json(result);
});

// GET /registry - List registered tools
toolCallRoutes.get("/registry", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const tools = listTools();
  return c.json({ tools });
});

// POST /registry - Register a tool
toolCallRoutes.post("/registry", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const body = await c.req.json<{
    name?: string;
    description?: string;
    riskLevel?: string;
    requiredPermissions?: string[];
    parameterRules?: { paramName: string; validation: string; pattern?: string }[];
    rateLimit?: { maxCalls: number; windowMs: number };
    owaspRisks?: string[];
  }>();

  if (!body.name || typeof body.name !== "string") {
    return c.json({ error: "name is required", status: 400 }, 400);
  }
  if (!body.description || typeof body.description !== "string") {
    return c.json({ error: "description is required", status: 400 }, 400);
  }
  if (!body.riskLevel || !VALID_RISK_LEVELS.has(body.riskLevel)) {
    return c.json(
      { error: `riskLevel must be one of: ${[...VALID_RISK_LEVELS].join(", ")}`, status: 400 },
      400,
    );
  }

  // Validate parameter rules if provided
  if (body.parameterRules) {
    for (const rule of body.parameterRules) {
      if (!rule.paramName || !VALID_VALIDATIONS.has(rule.validation)) {
        return c.json(
          { error: `Invalid parameter rule: validation must be one of ${[...VALID_VALIDATIONS].join(", ")}`, status: 400 },
          400,
        );
      }
    }
  }

  const tool = registerTool({
    name: body.name,
    description: body.description,
    riskLevel: body.riskLevel as "safe" | "moderate" | "dangerous" | "critical",
    requiredPermissions: body.requiredPermissions ?? [],
    parameterRules: (body.parameterRules ?? []).map((r) => ({
      paramName: r.paramName,
      validation: r.validation as "path_safe" | "sql_safe" | "url_safe" | "no_shell_chars" | "regex",
      pattern: r.pattern,
    })),
    rateLimit: body.rateLimit,
    owaspRisks: body.owaspRisks,
  });

  return c.json(tool, 201);
});

// POST /evaluate - Check if a tool call should be allowed
toolCallRoutes.post("/evaluate", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const body = await c.req.json<{
    toolName?: string;
    parameters?: Record<string, unknown>;
    agentId?: string;
    mcpServer?: string;
  }>();

  if (!body.toolName || typeof body.toolName !== "string") {
    return c.json({ error: "toolName is required", status: 400 }, 400);
  }
  if (!body.agentId || typeof body.agentId !== "string") {
    return c.json({ error: "agentId is required", status: 400 }, 400);
  }

  const evaluation = evaluateToolCall({
    toolName: body.toolName,
    parameters: body.parameters ?? {},
    agentId: body.agentId,
    mcpServer: body.mcpServer,
  });

  return c.json(evaluation);
});

// GET /stats - Tool call statistics
toolCallRoutes.get("/stats", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const agentId = c.req.query("agentId");
  const stats = getToolStats(agentId ?? undefined);
  return c.json(stats);
});

export { toolCallRoutes };
