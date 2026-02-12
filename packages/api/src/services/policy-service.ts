import crypto from "node:crypto";
import { eq, and, desc } from "drizzle-orm";
import type {
  Policy,
  PolicyRailType,
  PolicyCondition,
  PolicyAction,
  PolicyScope,
  PolicyEvent,
  PolicyEvaluationResult,
} from "@clawsec/shared";
import { db } from "../db/index.js";
import { policies } from "../db/schema.js";
import { getTemplates } from "./policy-templates.js";

function toPolicy(row: typeof policies.$inferSelect): Policy {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? "",
    enabled: row.enabled,
    priority: row.priority,
    railType: row.railType as PolicyRailType,
    conditions: (row.conditions as PolicyCondition[]) ?? [],
    actions: (row.actions as PolicyAction[]) ?? [],
    scope: (row.scope as PolicyScope) ?? undefined,
    owaspRisks: (row.owaspRisks as string[]) ?? undefined,
    createdAt: row.createdAt?.toISOString() ?? "",
    updatedAt: row.updatedAt?.toISOString() ?? "",
  };
}

export interface CreatePolicyInput {
  name: string;
  description?: string;
  enabled?: boolean;
  priority?: number;
  railType: PolicyRailType;
  conditions: PolicyCondition[];
  actions: PolicyAction[];
  scope?: PolicyScope;
  owaspRisks?: string[];
}

export async function createPolicy(input: CreatePolicyInput): Promise<Policy> {
  const id = `pol-${crypto.randomUUID()}`;
  const [row] = await db
    .insert(policies)
    .values({
      id,
      name: input.name,
      description: input.description ?? "",
      enabled: input.enabled ?? true,
      priority: input.priority ?? 0,
      railType: input.railType,
      conditions: input.conditions,
      actions: input.actions,
      scope: input.scope ?? null,
      owaspRisks: input.owaspRisks ?? null,
    })
    .returning();

  if (!row) throw new Error("Failed to create policy");
  return toPolicy(row);
}

export async function getPolicy(id: string): Promise<Policy | null> {
  const [row] = await db.select().from(policies).where(eq(policies.id, id));
  return row ? toPolicy(row) : null;
}

export interface PolicyFilters {
  railType?: PolicyRailType;
  enabled?: boolean;
}

export async function listPolicies(
  filters?: PolicyFilters,
): Promise<Policy[]> {
  const conditions = [];
  if (filters?.railType) {
    conditions.push(eq(policies.railType, filters.railType));
  }
  if (filters?.enabled !== undefined) {
    conditions.push(eq(policies.enabled, filters.enabled));
  }

  const where = conditions.length === 0
    ? undefined
    : conditions.length === 1
      ? conditions[0]!
      : and(...conditions)!;

  const rows = where
    ? await db.select().from(policies).where(where).orderBy(desc(policies.priority))
    : await db.select().from(policies).orderBy(desc(policies.priority));

  return rows.map(toPolicy);
}

export interface UpdatePolicyInput {
  name?: string;
  description?: string;
  enabled?: boolean;
  priority?: number;
  railType?: PolicyRailType;
  conditions?: PolicyCondition[];
  actions?: PolicyAction[];
  scope?: PolicyScope;
  owaspRisks?: string[];
}

export async function updatePolicy(
  id: string,
  input: UpdatePolicyInput,
): Promise<Policy | null> {
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (input.name !== undefined) updates.name = input.name;
  if (input.description !== undefined) updates.description = input.description;
  if (input.enabled !== undefined) updates.enabled = input.enabled;
  if (input.priority !== undefined) updates.priority = input.priority;
  if (input.railType !== undefined) updates.railType = input.railType;
  if (input.conditions !== undefined) updates.conditions = input.conditions;
  if (input.actions !== undefined) updates.actions = input.actions;
  if (input.scope !== undefined) updates.scope = input.scope;
  if (input.owaspRisks !== undefined) updates.owaspRisks = input.owaspRisks;

  const [row] = await db
    .update(policies)
    .set(updates)
    .where(eq(policies.id, id))
    .returning();

  return row ? toPolicy(row) : null;
}

export async function deletePolicy(id: string): Promise<boolean> {
  const result = await db.delete(policies).where(eq(policies.id, id)).returning();
  return result.length > 0;
}

/** Check if a single condition matches an event. */
export function matchCondition(
  condition: PolicyCondition,
  event: PolicyEvent,
): boolean {
  const eventValue = event[condition.field];

  switch (condition.operator) {
    case "equals":
      return eventValue === condition.value;

    case "contains": {
      if (typeof eventValue !== "string" || typeof condition.value !== "string") return false;
      return eventValue.includes(condition.value);
    }

    case "matches": {
      if (typeof eventValue !== "string" || typeof condition.value !== "string") return false;
      try {
        return new RegExp(condition.value, "i").test(eventValue);
      } catch {
        return false;
      }
    }

    case "gt": {
      const numEvent = typeof eventValue === "number" ? eventValue : Number(eventValue);
      const numCondition = typeof condition.value === "number" ? condition.value : Number(condition.value);
      if (Number.isNaN(numEvent) || Number.isNaN(numCondition)) return false;
      return numEvent > numCondition;
    }

    case "lt": {
      const numEvent = typeof eventValue === "number" ? eventValue : Number(eventValue);
      const numCondition = typeof condition.value === "number" ? condition.value : Number(condition.value);
      if (Number.isNaN(numEvent) || Number.isNaN(numCondition)) return false;
      return numEvent < numCondition;
    }

    case "in": {
      if (!Array.isArray(condition.value)) return false;
      return condition.value.includes(String(eventValue));
    }

    case "not_in": {
      if (!Array.isArray(condition.value)) return false;
      return !condition.value.includes(String(eventValue));
    }

    default:
      return false;
  }
}

/** Check if all conditions match an event (AND logic). */
export function matchAllConditions(
  conditions: PolicyCondition[],
  event: PolicyEvent,
): boolean {
  if (conditions.length === 0) return true;
  return conditions.every((c) => matchCondition(c, event));
}

/** Default severity-based fallback when no policy matches. */
function defaultFallback(event: PolicyEvent): PolicyEvaluationResult {
  const severity = event.severity;
  if (!severity) {
    return { matched: false, policy: null, actions: [], railType: null };
  }

  const actions: PolicyAction[] = [];
  if (severity === "critical" || severity === "high") {
    actions.push({ type: "alert", config: { severity } });
  } else if (severity === "medium") {
    actions.push({ type: "log", config: { severity } });
  }

  return {
    matched: actions.length > 0,
    policy: null,
    actions,
    railType: null,
  };
}

/**
 * Evaluate an event against all enabled policies.
 * Policies are sorted by priority (descending) and grouped by railType.
 * First matching policy determines actions. Falls back to severity-based mapping.
 */
export async function evaluateEvent(
  event: PolicyEvent,
): Promise<PolicyEvaluationResult> {
  const allPolicies = await listPolicies({ enabled: true });

  // Sort by priority descending (higher priority first)
  const sorted = [...allPolicies].sort((a, b) => b.priority - a.priority);

  for (const policy of sorted) {
    if (matchAllConditions(policy.conditions, event)) {
      return {
        matched: true,
        policy,
        actions: policy.actions,
        railType: policy.railType,
      };
    }
  }

  return defaultFallback(event);
}

export { getTemplates };
