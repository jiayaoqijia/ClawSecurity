import { describe, it, expect, beforeEach } from "vitest";
import { Hono } from "hono";
import { RuleRegistry } from "@clawsec/scanner";
import type { RuleDefinition } from "@clawsec/scanner";
import { rules, setRegistry } from "./rules.js";

function buildApp() {
  const app = new Hono();
  app.route("/api/rules", rules);
  return app;
}

const mockRules: RuleDefinition[] = [
  {
    id: "clawsec-azd-001-incomplete-bounds-fix",
    name: "clawsec-azd-001-incomplete-bounds-fix",
    description: "strncpy without bounds check on sibling functions",
    severity: "ERROR",
    source: "anthropic-red-team-2026",
    patterns: null,
    language: ["c"],
    category: "security",
  },
  {
    id: "clawsec-azd-002-unsafe-strcat-chain",
    name: "clawsec-azd-002-unsafe-strcat-chain",
    description: "Successive strcat calls without length validation",
    severity: "ERROR",
    source: "anthropic-red-team-2026",
    patterns: null,
    language: ["c"],
    category: "security",
  },
  {
    id: "openclaw-eval-in-skill",
    name: "openclaw-eval-in-skill",
    description: "Use of eval() detected",
    severity: "ERROR",
    source: "openclaw",
    patterns: null,
    language: ["typescript", "javascript"],
    category: "security",
  },
  {
    id: "clawsec-preinstall-script",
    name: "clawsec-preinstall-script",
    description: "Preinstall script detected",
    severity: "WARNING",
    source: "supply-chain",
    patterns: null,
    language: ["json"],
    category: "security",
  },
  {
    id: "perf-rule-001",
    name: "perf-rule-001",
    description: "Performance issue",
    severity: "INFO",
    source: "clawsec-bundled",
    patterns: null,
    language: ["typescript"],
    category: "performance",
  },
];

function createMockRegistry(): RuleRegistry {
  const reg = new RuleRegistry();
  reg.mergeRules(mockRules);
  return reg;
}

describe("rules routes", () => {
  const app = buildApp();

  beforeEach(() => {
    setRegistry(createMockRegistry());
  });

  describe("GET /api/rules", () => {
    it("returns all rules with default pagination", async () => {
      const res = await app.request("/api/rules");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.rules).toHaveLength(5);
      expect(body.total).toBe(5);
      expect(body.limit).toBe(50);
      expect(body.offset).toBe(0);
    });

    it("filters by source", async () => {
      const res = await app.request("/api/rules?source=anthropic-red-team-2026");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.rules).toHaveLength(2);
      expect(body.total).toBe(2);
      for (const rule of body.rules) {
        expect(rule.source).toBe("anthropic-red-team-2026");
      }
    });

    it("filters by category", async () => {
      const res = await app.request("/api/rules?category=performance");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.rules).toHaveLength(1);
      expect(body.rules[0].id).toBe("perf-rule-001");
    });

    it("filters by severity", async () => {
      const res = await app.request("/api/rules?severity=WARNING");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.rules).toHaveLength(1);
      expect(body.rules[0].severity).toBe("WARNING");
    });

    it("paginates with limit and offset", async () => {
      const res = await app.request("/api/rules?limit=2&offset=1");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.rules).toHaveLength(2);
      expect(body.total).toBe(5);
      expect(body.limit).toBe(2);
      expect(body.offset).toBe(1);
    });

    it("returns empty array for non-matching source", async () => {
      const res = await app.request("/api/rules?source=nonexistent");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.rules).toHaveLength(0);
      expect(body.total).toBe(0);
    });

    it("rejects invalid severity with 400", async () => {
      const res = await app.request("/api/rules?severity=INVALID");
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid query parameters");
    });

    it("rejects limit below 1 with 400", async () => {
      const res = await app.request("/api/rules?limit=0");
      expect(res.status).toBe(400);
    });

    it("rejects negative offset with 400", async () => {
      const res = await app.request("/api/rules?offset=-1");
      expect(res.status).toBe(400);
    });
  });

  describe("GET /api/rules/:id", () => {
    it("returns a single rule by ID", async () => {
      const res = await app.request("/api/rules/clawsec-azd-001-incomplete-bounds-fix");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.id).toBe("clawsec-azd-001-incomplete-bounds-fix");
      expect(body.source).toBe("anthropic-red-team-2026");
      expect(body.severity).toBe("ERROR");
    });

    it("returns 404 for non-existent rule", async () => {
      const res = await app.request("/api/rules/nonexistent-rule");
      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toBe("Rule not found");
    });
  });

  describe("GET /api/rules/updates", () => {
    it("returns empty updates with valid since parameter", async () => {
      const res = await app.request("/api/rules/updates?since=2026-01-01T00:00:00.000Z");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.rules).toEqual([]);
      expect(body.hasUpdates).toBe(false);
      expect(body.since).toBe("2026-01-01T00:00:00.000Z");
    });

    it("rejects missing since parameter with 400", async () => {
      const res = await app.request("/api/rules/updates");
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid query parameters");
    });

    it("rejects invalid date in since parameter with 400", async () => {
      const res = await app.request("/api/rules/updates?since=not-a-date");
      expect(res.status).toBe(400);
    });

    it("accepts a future timestamp in since parameter", async () => {
      const futureDate = "2099-12-31T23:59:59.000Z";
      const res = await app.request(`/api/rules/updates?since=${futureDate}`);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.hasUpdates).toBe(false);
      expect(body.since).toBe(futureDate);
    });
  });

  describe("GET /api/rules edge cases", () => {
    it("returns empty when registry has no rules matching category", async () => {
      const res = await app.request("/api/rules?category=nonexistent-category");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.rules).toHaveLength(0);
      expect(body.total).toBe(0);
    });

    it("handles rule IDs with special characters", async () => {
      const reg = new RuleRegistry();
      reg.mergeRules([
        {
          id: "rule/with-special_chars.v2",
          name: "rule/with-special_chars.v2",
          description: "Rule with special chars in ID",
          severity: "WARNING",
          source: "test",
          patterns: null,
          language: ["typescript"],
          category: "security",
        },
      ]);
      setRegistry(reg);

      const res = await app.request("/api/rules/rule%2Fwith-special_chars.v2");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.id).toBe("rule/with-special_chars.v2");
    });

    it("returns correct pagination for offset beyond total", async () => {
      const res = await app.request("/api/rules?offset=100&limit=10");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.rules).toHaveLength(0);
      expect(body.total).toBe(5);
      expect(body.offset).toBe(100);
    });

    it("rejects limit above 200", async () => {
      const res = await app.request("/api/rules?limit=201");
      expect(res.status).toBe(400);
    });

    it("handles empty registry gracefully", async () => {
      const emptyReg = new RuleRegistry();
      setRegistry(emptyReg);

      const res = await app.request("/api/rules");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.rules).toHaveLength(0);
      expect(body.total).toBe(0);
    });

    it("returns 404 for rule lookup in empty registry", async () => {
      const emptyReg = new RuleRegistry();
      setRegistry(emptyReg);

      const res = await app.request("/api/rules/any-rule-id");
      expect(res.status).toBe(404);
    });
  });
});
