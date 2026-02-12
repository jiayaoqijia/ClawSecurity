import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

vi.mock("../services/policy-service.js", () => ({
  createPolicy: vi.fn(),
  getPolicy: vi.fn(),
  listPolicies: vi.fn(),
  updatePolicy: vi.fn(),
  deletePolicy: vi.fn(),
  evaluateEvent: vi.fn(),
  getTemplates: vi.fn(),
}));

const {
  createPolicy,
  getPolicy,
  listPolicies,
  updatePolicy,
  deletePolicy,
  evaluateEvent,
  getTemplates,
} = await import("../services/policy-service.js");
const { policyRoutes } = await import("./policy.js");

function buildApp() {
  const app = new Hono();
  app.use("*", async (c, next) => {
    const userId = c.req.header("x-user-id");
    if (userId) {
      c.set("user", { id: userId, email: "test@example.com", name: "Test", role: "user", createdAt: "" });
    } else {
      c.set("user", null);
    }
    return next();
  });
  app.route("/api/v1/policies", policyRoutes);
  return app;
}

const mockPolicy = {
  id: "pol-001",
  name: "Test policy",
  description: "Test description",
  enabled: true,
  priority: 10,
  railType: "input" as const,
  conditions: [{ field: "event_type" as const, operator: "equals" as const, value: "prompt_injection" }],
  actions: [{ type: "alert" as const, config: { severity: "high" } }],
  scope: undefined,
  owaspRisks: ["ASI01"],
  createdAt: "2026-01-15T00:00:00.000Z",
  updatedAt: "2026-01-15T00:00:00.000Z",
};

const validCreateBody = {
  name: "New policy",
  railType: "input",
  conditions: [{ field: "event_type", operator: "equals", value: "test" }],
  actions: [{ type: "alert" }],
};

describe("policy routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/v1/policies", () => {
    it("returns list of policies", async () => {
      vi.mocked(listPolicies).mockResolvedValue([mockPolicy]);

      const res = await app.request("/api/v1/policies", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(1);
      expect(body[0].id).toBe("pol-001");
    });

    it("passes railType filter", async () => {
      vi.mocked(listPolicies).mockResolvedValue([]);

      await app.request("/api/v1/policies?railType=execution", {
        headers: { "x-user-id": "user-001" },
      });

      expect(listPolicies).toHaveBeenCalledWith({
        railType: "execution",
        enabled: undefined,
      });
    });

    it("passes enabled=true filter", async () => {
      vi.mocked(listPolicies).mockResolvedValue([]);

      await app.request("/api/v1/policies?enabled=true", {
        headers: { "x-user-id": "user-001" },
      });

      expect(listPolicies).toHaveBeenCalledWith({
        railType: undefined,
        enabled: true,
      });
    });

    it("passes enabled=false filter", async () => {
      vi.mocked(listPolicies).mockResolvedValue([]);

      await app.request("/api/v1/policies?enabled=false", {
        headers: { "x-user-id": "user-001" },
      });

      expect(listPolicies).toHaveBeenCalledWith({
        railType: undefined,
        enabled: false,
      });
    });
  });

  describe("POST /api/v1/policies", () => {
    it("creates a policy with valid body", async () => {
      vi.mocked(createPolicy).mockResolvedValue(mockPolicy);

      const res = await app.request("/api/v1/policies", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify(validCreateBody),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.id).toBe("pol-001");
    });

    it("returns 400 for missing name", async () => {
      const res = await app.request("/api/v1/policies", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ railType: "input", conditions: [{ field: "event_type", operator: "equals", value: "x" }], actions: [{ type: "log" }] }),
      });
      expect(res.status).toBe(400);
    });

    it("returns 400 for invalid railType", async () => {
      const res = await app.request("/api/v1/policies", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ ...validCreateBody, railType: "invalid" }),
      });
      expect(res.status).toBe(400);
    });

    it("returns 400 for empty conditions", async () => {
      const res = await app.request("/api/v1/policies", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ ...validCreateBody, conditions: [] }),
      });
      expect(res.status).toBe(400);
    });

    it("returns 400 for empty actions", async () => {
      const res = await app.request("/api/v1/policies", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ ...validCreateBody, actions: [] }),
      });
      expect(res.status).toBe(400);
    });

    it("returns 400 for invalid condition field", async () => {
      const res = await app.request("/api/v1/policies", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({
          ...validCreateBody,
          conditions: [{ field: "bad_field", operator: "equals", value: "x" }],
        }),
      });
      expect(res.status).toBe(400);
    });

    it("returns 400 for invalid action type", async () => {
      const res = await app.request("/api/v1/policies", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({
          ...validCreateBody,
          actions: [{ type: "explode" }],
        }),
      });
      expect(res.status).toBe(400);
    });

    it("accepts optional scope and owaspRisks", async () => {
      vi.mocked(createPolicy).mockResolvedValue({ ...mockPolicy, owaspRisks: ["ASI01", "ASI02"] });

      const res = await app.request("/api/v1/policies", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({
          ...validCreateBody,
          scope: { agents: ["agent-1"], maxActionsPerMinute: 30 },
          owaspRisks: ["ASI01", "ASI02"],
        }),
      });
      expect(res.status).toBe(201);
    });
  });

  describe("GET /api/v1/policies/templates", () => {
    it("returns templates", async () => {
      vi.mocked(getTemplates).mockReturnValue([
        {
          id: "tmpl-1",
          name: "Template 1",
          description: "Desc",
          railType: "input",
          conditions: [{ field: "event_type", operator: "equals", value: "test" }],
          actions: [{ type: "alert" }],
          owaspRisks: ["ASI01"],
        },
      ]);

      const res = await app.request("/api/v1/policies/templates", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(1);
      expect(body[0].id).toBe("tmpl-1");
    });
  });

  describe("POST /api/v1/policies/evaluate", () => {
    it("evaluates event against policies", async () => {
      vi.mocked(evaluateEvent).mockResolvedValue({
        matched: true,
        policy: mockPolicy,
        actions: mockPolicy.actions,
        railType: "input",
      });

      const res = await app.request("/api/v1/policies/evaluate", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ event_type: "prompt_injection", risk_score: 0.9 }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.matched).toBe(true);
      expect(body.policy.id).toBe("pol-001");
    });

    it("returns no match result", async () => {
      vi.mocked(evaluateEvent).mockResolvedValue({
        matched: false,
        policy: null,
        actions: [],
        railType: null,
      });

      const res = await app.request("/api/v1/policies/evaluate", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ event_type: "benign" }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.matched).toBe(false);
    });
  });

  describe("GET /api/v1/policies/:id", () => {
    it("returns a policy by ID", async () => {
      vi.mocked(getPolicy).mockResolvedValue(mockPolicy);

      const res = await app.request("/api/v1/policies/pol-001", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.id).toBe("pol-001");
    });

    it("returns 404 when not found", async () => {
      vi.mocked(getPolicy).mockResolvedValue(null);

      const res = await app.request("/api/v1/policies/pol-nonexistent", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(404);
    });
  });

  describe("PUT /api/v1/policies/:id", () => {
    it("updates a policy", async () => {
      vi.mocked(updatePolicy).mockResolvedValue({ ...mockPolicy, name: "Updated" });

      const res = await app.request("/api/v1/policies/pol-001", {
        method: "PUT",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Updated" }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.name).toBe("Updated");
    });

    it("returns 404 when policy not found", async () => {
      vi.mocked(updatePolicy).mockResolvedValue(null);

      const res = await app.request("/api/v1/policies/pol-nonexistent", {
        method: "PUT",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Updated" }),
      });
      expect(res.status).toBe(404);
    });

    it("returns 400 for invalid railType in update", async () => {
      const res = await app.request("/api/v1/policies/pol-001", {
        method: "PUT",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ railType: "invalid_type" }),
      });
      expect(res.status).toBe(400);
    });
  });

  describe("DELETE /api/v1/policies/:id", () => {
    it("deletes a policy", async () => {
      vi.mocked(deletePolicy).mockResolvedValue(true);

      const res = await app.request("/api/v1/policies/pol-001", {
        method: "DELETE",
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
    });

    it("returns 404 when policy not found", async () => {
      vi.mocked(deletePolicy).mockResolvedValue(false);

      const res = await app.request("/api/v1/policies/pol-nonexistent", {
        method: "DELETE",
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(404);
    });
  });
});
