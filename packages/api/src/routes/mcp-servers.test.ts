import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

vi.mock("../services/mcp-server-service.js", () => ({
  registerServer: vi.fn(),
  listServers: vi.fn(),
  getServer: vi.fn(),
  updateTrustLevel: vi.fn(),
  auditServer: vi.fn(),
}));

const {
  registerServer,
  listServers,
  updateTrustLevel,
  auditServer,
} = await import("../services/mcp-server-service.js");
const { mcpServerRoutes } = await import("./mcp-servers.js");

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
  app.route("/api/v1/mcp", mcpServerRoutes);
  return app;
}

describe("mcp-servers routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/v1/mcp/servers", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/mcp/servers");
      expect(res.status).toBe(401);
    });

    it("returns list of servers", async () => {
      vi.mocked(listServers).mockReturnValue([
        { id: "s1", name: "Test MCP", url: "https://mcp.test.com", verified: false, trustLevel: "unknown", allowedTools: [] },
      ] as never);

      const res = await app.request("/api/v1/mcp/servers", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.servers).toHaveLength(1);
      expect(body.servers[0].name).toBe("Test MCP");
    });
  });

  describe("POST /api/v1/mcp/servers", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/mcp/servers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Test", url: "https://test.com" }),
      });
      expect(res.status).toBe(401);
    });

    it("registers a server and returns 201", async () => {
      const mockServer = {
        id: "s1",
        name: "New MCP",
        url: "https://new.mcp.com",
        verified: false,
        trustLevel: "unknown",
        allowedTools: ["tool_a"],
      };
      vi.mocked(registerServer).mockReturnValue(mockServer as never);

      const res = await app.request("/api/v1/mcp/servers", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "New MCP",
          url: "https://new.mcp.com",
          allowedTools: ["tool_a"],
        }),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.name).toBe("New MCP");
    });

    it("returns 400 for missing name", async () => {
      const res = await app.request("/api/v1/mcp/servers", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ url: "https://test.com" }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("name");
    });

    it("returns 400 for missing url", async () => {
      const res = await app.request("/api/v1/mcp/servers", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Test" }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("url");
    });

    it("returns 400 for invalid trustLevel", async () => {
      const res = await app.request("/api/v1/mcp/servers", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Test", url: "https://test.com", trustLevel: "invalid" }),
      });
      expect(res.status).toBe(400);
    });
  });

  describe("PUT /api/v1/mcp/servers/:id/trust", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/mcp/servers/s1/trust", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trustLevel: "trusted" }),
      });
      expect(res.status).toBe(401);
    });

    it("updates trust level", async () => {
      vi.mocked(updateTrustLevel).mockReturnValue({
        id: "s1",
        name: "Test",
        url: "https://test.com",
        verified: true,
        trustLevel: "trusted",
        allowedTools: [],
      } as never);

      const res = await app.request("/api/v1/mcp/servers/s1/trust", {
        method: "PUT",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ trustLevel: "trusted" }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.trustLevel).toBe("trusted");
    });

    it("returns 404 for non-existent server", async () => {
      vi.mocked(updateTrustLevel).mockReturnValue(undefined);

      const res = await app.request("/api/v1/mcp/servers/nonexistent/trust", {
        method: "PUT",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ trustLevel: "blocked" }),
      });
      expect(res.status).toBe(404);
    });

    it("returns 400 for invalid trustLevel", async () => {
      const res = await app.request("/api/v1/mcp/servers/s1/trust", {
        method: "PUT",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ trustLevel: "super_trusted" }),
      });
      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/v1/mcp/servers/:id/audit", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/mcp/servers/s1/audit", {
        method: "POST",
      });
      expect(res.status).toBe(401);
    });

    it("triggers audit and returns result", async () => {
      const auditDate = new Date();
      vi.mocked(auditServer).mockReturnValue({
        id: "s1",
        name: "Test",
        url: "https://test.com",
        verified: false,
        trustLevel: "unknown",
        allowedTools: [],
        lastAuditAt: auditDate,
      } as never);

      const res = await app.request("/api/v1/mcp/servers/s1/audit", {
        method: "POST",
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.server.name).toBe("Test");
      expect(body.auditedAt).toBeDefined();
    });

    it("returns 404 for non-existent server", async () => {
      vi.mocked(auditServer).mockReturnValue(undefined);

      const res = await app.request("/api/v1/mcp/servers/nonexistent/audit", {
        method: "POST",
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(404);
    });
  });
});
