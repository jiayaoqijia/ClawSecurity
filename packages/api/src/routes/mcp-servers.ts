import { Hono } from "hono";
import {
  registerServer,
  listServers,
  updateTrustLevel,
  auditServer,
} from "../services/mcp-server-service.js";

const mcpServerRoutes = new Hono();

const VALID_TRUST_LEVELS = new Set(["trusted", "verified", "unknown", "blocked"]);

// GET /servers - List all MCP servers
mcpServerRoutes.get("/servers", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const servers = listServers();
  return c.json({ servers });
});

// POST /servers - Register an MCP server
mcpServerRoutes.post("/servers", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const body = await c.req.json<{
    name?: string;
    url?: string;
    verified?: boolean;
    trustLevel?: string;
    allowedTools?: string[];
  }>();

  if (!body.name || typeof body.name !== "string") {
    return c.json({ error: "name is required", status: 400 }, 400);
  }
  if (!body.url || typeof body.url !== "string") {
    return c.json({ error: "url is required", status: 400 }, 400);
  }
  if (body.trustLevel && !VALID_TRUST_LEVELS.has(body.trustLevel)) {
    return c.json(
      { error: `trustLevel must be one of: ${[...VALID_TRUST_LEVELS].join(", ")}`, status: 400 },
      400,
    );
  }

  const server = registerServer({
    name: body.name,
    url: body.url,
    verified: body.verified ?? false,
    trustLevel: (body.trustLevel as "trusted" | "verified" | "unknown" | "blocked") ?? "unknown",
    allowedTools: body.allowedTools ?? [],
  });

  return c.json(server, 201);
});

// PUT /servers/:id/trust - Update trust level
mcpServerRoutes.put("/servers/:id/trust", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const id = c.req.param("id");
  const body = await c.req.json<{ trustLevel?: string }>();

  if (!body.trustLevel || !VALID_TRUST_LEVELS.has(body.trustLevel)) {
    return c.json(
      { error: `trustLevel must be one of: ${[...VALID_TRUST_LEVELS].join(", ")}`, status: 400 },
      400,
    );
  }

  const server = updateTrustLevel(
    id,
    body.trustLevel as "trusted" | "verified" | "unknown" | "blocked",
  );
  if (!server) {
    return c.json({ error: "Server not found", status: 404 }, 404);
  }

  return c.json(server);
});

// POST /servers/:id/audit - Trigger audit
mcpServerRoutes.post("/servers/:id/audit", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const id = c.req.param("id");
  const server = auditServer(id);
  if (!server) {
    return c.json({ error: "Server not found", status: 404 }, 404);
  }

  return c.json({ server, auditedAt: server.lastAuditAt });
});

export { mcpServerRoutes };
