import { Hono } from "hono";
import { z } from "zod";
import type { PolicyRailType, PolicyEvent } from "@clawsec/shared";
import {
  createPolicy,
  getPolicy,
  listPolicies,
  updatePolicy,
  deletePolicy,
  evaluateEvent,
  getTemplates,
} from "../services/policy-service.js";

const policyRoutes = new Hono();

const conditionSchema = z.object({
  field: z.enum([
    "event_type", "severity", "process_name", "file_path",
    "network_dest", "content_match", "risk_score", "tool_name",
    "agent_id", "mcp_server",
  ]),
  operator: z.enum(["equals", "contains", "matches", "gt", "lt", "in", "not_in"]),
  value: z.union([z.string(), z.number(), z.array(z.string())]),
});

const actionSchema = z.object({
  type: z.enum([
    "log", "notify", "alert", "suspend", "kill",
    "quarantine", "block_network", "webhook", "sanitize", "rate_limit",
  ]),
  config: z.record(z.string(), z.unknown()).optional(),
});

const scopeSchema = z.object({
  agents: z.array(z.string()).optional(),
  directories: z.array(z.string()).optional(),
  users: z.array(z.string()).optional(),
  maxActionsPerMinute: z.number().optional(),
  allowedTools: z.array(z.string()).optional(),
}).optional();

const createPolicySchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  enabled: z.boolean().optional(),
  priority: z.number().int().optional(),
  railType: z.enum(["input", "output", "execution", "network", "filesystem"]),
  conditions: z.array(conditionSchema).min(1),
  actions: z.array(actionSchema).min(1),
  scope: scopeSchema,
  owaspRisks: z.array(z.string()).optional(),
});

const updatePolicySchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  enabled: z.boolean().optional(),
  priority: z.number().int().optional(),
  railType: z.enum(["input", "output", "execution", "network", "filesystem"]).optional(),
  conditions: z.array(conditionSchema).optional(),
  actions: z.array(actionSchema).optional(),
  scope: scopeSchema,
  owaspRisks: z.array(z.string()).optional(),
});

// GET /api/v1/policies/templates - List pre-built templates (must be before /:id)
policyRoutes.get("/templates", async (c) => {
  const templates = getTemplates();
  return c.json(templates);
});

// GET /api/v1/policies - List policies with optional filters
policyRoutes.get("/", async (c) => {
  const railType = c.req.query("railType") as PolicyRailType | undefined;
  const enabledStr = c.req.query("enabled");
  const enabled = enabledStr === "true" ? true : enabledStr === "false" ? false : undefined;

  const result = await listPolicies({ railType, enabled });
  return c.json(result);
});

// POST /api/v1/policies - Create policy
policyRoutes.post("/", async (c) => {
  const body = await c.req.json();
  const parsed = createPolicySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Validation failed", details: parsed.error.issues, status: 400 }, 400);
  }

  const policy = await createPolicy(parsed.data);
  return c.json(policy, 201);
});

// POST /api/v1/policies/evaluate - Test event against policies
policyRoutes.post("/evaluate", async (c) => {
  const body = await c.req.json<PolicyEvent>();
  const result = await evaluateEvent(body);
  return c.json(result);
});

// GET /api/v1/policies/:id - Get policy
policyRoutes.get("/:id", async (c) => {
  const policy = await getPolicy(c.req.param("id"));
  if (!policy) {
    return c.json({ error: "Policy not found", status: 404 }, 404);
  }
  return c.json(policy);
});

// PUT /api/v1/policies/:id - Update policy
policyRoutes.put("/:id", async (c) => {
  const body = await c.req.json();
  const parsed = updatePolicySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Validation failed", details: parsed.error.issues, status: 400 }, 400);
  }

  const policy = await updatePolicy(c.req.param("id"), parsed.data);
  if (!policy) {
    return c.json({ error: "Policy not found", status: 404 }, 404);
  }
  return c.json(policy);
});

// DELETE /api/v1/policies/:id - Delete policy
policyRoutes.delete("/:id", async (c) => {
  const deleted = await deletePolicy(c.req.param("id"));
  if (!deleted) {
    return c.json({ error: "Policy not found", status: 404 }, 404);
  }
  return c.json({ success: true });
});

export { policyRoutes };
