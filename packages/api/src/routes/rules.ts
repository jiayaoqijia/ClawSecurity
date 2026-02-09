import { Hono } from "hono";
import { RuleRegistry } from "@clawsec/scanner";
import type { RuleDefinition } from "@clawsec/scanner";
import { z } from "zod";

const rules = new Hono();

// Singleton registry -- loaded once on first request
let registry: RuleRegistry | null = null;

function getRegistry(): RuleRegistry {
  if (!registry) {
    registry = new RuleRegistry();
    registry.loadRules();
  }
  return registry;
}

// Allow tests to inject a mock registry
export function setRegistry(r: RuleRegistry): void {
  registry = r;
}

const listQuerySchema = z.object({
  source: z.string().optional(),
  category: z.string().optional(),
  severity: z.enum(["ERROR", "WARNING", "INFO"]).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

const updatesQuerySchema = z.object({
  since: z.string().refine(
    (s) => !Number.isNaN(Date.parse(s)),
    { message: "since must be a valid ISO 8601 timestamp" },
  ),
});

// GET /api/rules - List rules with optional filters and pagination
rules.get("/", (c) => {
  const raw = {
    source: c.req.query("source"),
    category: c.req.query("category"),
    severity: c.req.query("severity"),
    limit: c.req.query("limit"),
    offset: c.req.query("offset"),
  };

  const parsed = listQuerySchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: "Invalid query parameters", details: parsed.error.issues }, 400);
  }

  const { source, category, severity, limit = 50, offset = 0 } = parsed.data;

  const reg = getRegistry();
  let result: RuleDefinition[];

  if (source) {
    result = reg.getRulesBySource(source);
  } else if (category) {
    result = reg.getRulesByCategory(category);
  } else if (severity) {
    result = reg.getRulesBySeverity(severity);
  } else {
    result = reg.getAllRules();
  }

  const total = result.length;
  const paginated = result.slice(offset, offset + limit);

  return c.json({ rules: paginated, total, limit, offset });
});

// GET /api/rules/updates - Check for rule updates since a timestamp
rules.get("/updates", (c) => {
  const raw = { since: c.req.query("since") };
  const parsed = updatesQuerySchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: "Invalid query parameters", details: parsed.error.issues }, 400);
  }

  // For now, bundled rules don't have timestamps -- return empty array.
  // When cloud rule sync is implemented, this will query the rule update feed.
  return c.json({ rules: [], since: parsed.data.since, hasUpdates: false });
});

// GET /api/rules/:id - Get single rule by ID
rules.get("/:id", (c) => {
  const id = c.req.param("id");
  const reg = getRegistry();
  const rule = reg.getRule(id);

  if (!rule) {
    return c.json({ error: "Rule not found", status: 404 }, 404);
  }

  return c.json(rule);
});

export { rules };
