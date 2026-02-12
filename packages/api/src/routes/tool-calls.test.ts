import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

vi.mock("../services/tool-call-service.js", () => ({
  logToolCall: vi.fn(),
  listToolCalls: vi.fn(),
  evaluateToolCall: vi.fn(),
  registerTool: vi.fn(),
  listTools: vi.fn(),
  getToolStats: vi.fn(),
}));

const {
  logToolCall,
  listToolCalls,
  evaluateToolCall,
  registerTool,
  listTools,
  getToolStats,
} = await import("../services/tool-call-service.js");
const { toolCallRoutes } = await import("./tool-calls.js");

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
  app.route("/api/v1/tools", toolCallRoutes);
  return app;
}

describe("tool-calls routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("POST /api/v1/tools/calls", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/tools/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId: "a1", toolName: "t1", parameters: {} }),
      });
      expect(res.status).toBe(401);
    });

    it("logs a valid tool call and returns 201", async () => {
      const mockCall = {
        id: "call-001",
        agentId: "agent-001",
        toolName: "file_read",
        parameters: { path: "/tmp/test" },
        riskScore: 0,
        timestamp: new Date(),
        blocked: false,
      };
      vi.mocked(logToolCall).mockReturnValue(mockCall as never);

      const res = await app.request("/api/v1/tools/calls", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: "agent-001",
          toolName: "file_read",
          parameters: { path: "/tmp/test" },
        }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.id).toBe("call-001");
    });

    it("returns 400 for missing agentId", async () => {
      const res = await app.request("/api/v1/tools/calls", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ toolName: "t1", parameters: {} }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("agentId");
    });

    it("returns 400 for missing toolName", async () => {
      const res = await app.request("/api/v1/tools/calls", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ agentId: "a1", parameters: {} }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("toolName");
    });

    it("returns 400 for missing parameters", async () => {
      const res = await app.request("/api/v1/tools/calls", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ agentId: "a1", toolName: "t1" }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("parameters");
    });
  });

  describe("GET /api/v1/tools/calls", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/tools/calls");
      expect(res.status).toBe(401);
    });

    it("returns tool call list", async () => {
      vi.mocked(listToolCalls).mockReturnValue({
        calls: [{ id: "c1", agentId: "a1", toolName: "t1", parameters: {}, riskScore: 0, timestamp: new Date(), blocked: false }],
        total: 1,
      } as never);

      const res = await app.request("/api/v1/tools/calls", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.calls).toHaveLength(1);
      expect(body.total).toBe(1);
    });
  });

  describe("GET /api/v1/tools/registry", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/tools/registry");
      expect(res.status).toBe(401);
    });

    it("returns registered tools", async () => {
      vi.mocked(listTools).mockReturnValue([
        { name: "file_read", description: "Read", riskLevel: "safe", requiredPermissions: [], parameterRules: [] },
      ] as never);

      const res = await app.request("/api/v1/tools/registry", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.tools).toHaveLength(1);
    });
  });

  describe("POST /api/v1/tools/registry", () => {
    it("registers a tool and returns 201", async () => {
      const mockTool = {
        name: "file_read",
        description: "Read a file",
        riskLevel: "safe",
        requiredPermissions: [],
        parameterRules: [],
      };
      vi.mocked(registerTool).mockReturnValue(mockTool as never);

      const res = await app.request("/api/v1/tools/registry", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify(mockTool),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.name).toBe("file_read");
    });

    it("returns 400 for missing name", async () => {
      const res = await app.request("/api/v1/tools/registry", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ description: "test", riskLevel: "safe" }),
      });
      expect(res.status).toBe(400);
    });

    it("returns 400 for invalid riskLevel", async () => {
      const res = await app.request("/api/v1/tools/registry", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ name: "t1", description: "test", riskLevel: "invalid" }),
      });
      expect(res.status).toBe(400);
    });

    it("returns 400 for invalid parameter rule validation", async () => {
      const res = await app.request("/api/v1/tools/registry", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "t1",
          description: "test",
          riskLevel: "safe",
          parameterRules: [{ paramName: "x", validation: "invalid" }],
        }),
      });
      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/v1/tools/evaluate", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/tools/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toolName: "t1", agentId: "a1" }),
      });
      expect(res.status).toBe(401);
    });

    it("evaluates a tool call", async () => {
      vi.mocked(evaluateToolCall).mockReturnValue({
        allowed: true,
        reason: "Allowed",
        matchedRules: [],
        riskScore: 0.1,
      });

      const res = await app.request("/api/v1/tools/evaluate", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ toolName: "file_read", agentId: "a1", parameters: {} }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.allowed).toBe(true);
    });

    it("returns 400 for missing toolName", async () => {
      const res = await app.request("/api/v1/tools/evaluate", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ agentId: "a1" }),
      });
      expect(res.status).toBe(400);
    });

    it("returns 400 for missing agentId", async () => {
      const res = await app.request("/api/v1/tools/evaluate", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ toolName: "t1" }),
      });
      expect(res.status).toBe(400);
    });
  });

  describe("GET /api/v1/tools/stats", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/tools/stats");
      expect(res.status).toBe(401);
    });

    it("returns stats", async () => {
      vi.mocked(getToolStats).mockReturnValue({
        totalCalls: 10,
        blockedCalls: 2,
        byTool: { file_read: 5, shell_exec: 5 },
        byRiskLevel: { safe: 5, moderate: 2, dangerous: 2, critical: 1 },
        avgRiskScore: 0.4,
      });

      const res = await app.request("/api/v1/tools/stats", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.totalCalls).toBe(10);
      expect(body.blockedCalls).toBe(2);
    });
  });
});
