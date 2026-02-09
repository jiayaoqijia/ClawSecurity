import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock user-service
vi.mock("../services/user-service.js", () => ({
  findById: vi.fn(),
  findByApiKey: vi.fn(),
  toPublicUser: vi.fn((u: any) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    createdAt: u.createdAt,
  })),
}));

const { findById, findByApiKey } = await import(
  "../services/user-service.js"
);

const { optionalAuth, requireAuth, signToken, verifyToken } = await import(
  "./auth.js"
);

const mockUser = {
  id: "user-001",
  email: "test@example.com",
  passwordHash: "hashed",
  name: "Test User",
  role: "user",
  apiKey: null,
  createdAt: "2026-01-15T00:00:00.000Z",
  updatedAt: "2026-01-15T00:00:00.000Z",
};

describe("auth middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("signToken / verifyToken", () => {
    it("signs and verifies a JWT token", async () => {
      const token = await signToken("user-001");
      expect(typeof token).toBe("string");
      expect(token.split(".")).toHaveLength(3);

      const userId = await verifyToken(token);
      expect(userId).toBe("user-001");
    });

    it("returns null for invalid token", async () => {
      const result = await verifyToken("invalid.token.here");
      expect(result).toBeNull();
    });

    it("returns null for empty string", async () => {
      const result = await verifyToken("");
      expect(result).toBeNull();
    });
  });

  describe("optionalAuth", () => {
    it("sets user to null when no Authorization header", async () => {
      const app = new Hono();
      app.use("*", optionalAuth);
      app.get("/test", (c) => {
        const user = c.get("user");
        return c.json({ user });
      });

      const res = await app.request("/test");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.user).toBeNull();
    });

    it("resolves user from Bearer JWT token", async () => {
      vi.mocked(findById).mockResolvedValue(mockUser as any);
      const token = await signToken("user-001");

      const app = new Hono();
      app.use("*", optionalAuth);
      app.get("/test", (c) => {
        const user = c.get("user");
        return c.json({ user });
      });

      const res = await app.request("/test", {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.user.id).toBe("user-001");
      expect(body.user.email).toBe("test@example.com");
    });

    it("resolves user from ApiKey header", async () => {
      vi.mocked(findByApiKey).mockResolvedValue(mockUser as any);

      const app = new Hono();
      app.use("*", optionalAuth);
      app.get("/test", (c) => {
        const user = c.get("user");
        return c.json({ user });
      });

      const res = await app.request("/test", {
        headers: { Authorization: "ApiKey abc123" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.user.id).toBe("user-001");
    });

    it("sets user to null for invalid Bearer token", async () => {
      const app = new Hono();
      app.use("*", optionalAuth);
      app.get("/test", (c) => {
        const user = c.get("user");
        return c.json({ user });
      });

      const res = await app.request("/test", {
        headers: { Authorization: "Bearer invalid" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.user).toBeNull();
    });

    it("sets user to null for unknown auth scheme", async () => {
      const app = new Hono();
      app.use("*", optionalAuth);
      app.get("/test", (c) => {
        const user = c.get("user");
        return c.json({ user });
      });

      const res = await app.request("/test", {
        headers: { Authorization: "Basic abc123" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.user).toBeNull();
    });
  });

  describe("requireAuth", () => {
    it("returns 401 when no Authorization header", async () => {
      const app = new Hono();
      app.use("*", requireAuth);
      app.get("/test", (c) => c.json({ ok: true }));

      const res = await app.request("/test");
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBe("Authentication required");
    });

    it("returns 401 for invalid Bearer token", async () => {
      const app = new Hono();
      app.use("*", requireAuth);
      app.get("/test", (c) => c.json({ ok: true }));

      const res = await app.request("/test", {
        headers: { Authorization: "Bearer invalid-token" },
      });
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBe("Invalid or expired credentials");
    });

    it("returns 401 for valid JWT but user not in DB", async () => {
      vi.mocked(findById).mockResolvedValue(null);
      const token = await signToken("deleted-user");

      const app = new Hono();
      app.use("*", requireAuth);
      app.get("/test", (c) => c.json({ ok: true }));

      const res = await app.request("/test", {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status).toBe(401);
    });

    it("allows request with valid Bearer token", async () => {
      vi.mocked(findById).mockResolvedValue(mockUser as any);
      const token = await signToken("user-001");

      const app = new Hono();
      app.use("*", requireAuth);
      app.get("/test", (c) => {
        const user = c.get("user");
        return c.json({ userId: user?.id });
      });

      const res = await app.request("/test", {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.userId).toBe("user-001");
    });

    it("allows request with valid ApiKey", async () => {
      vi.mocked(findByApiKey).mockResolvedValue(mockUser as any);

      const app = new Hono();
      app.use("*", requireAuth);
      app.get("/test", (c) => {
        const user = c.get("user");
        return c.json({ userId: user?.id });
      });

      const res = await app.request("/test", {
        headers: { Authorization: "ApiKey valid-key" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.userId).toBe("user-001");
    });

    it("returns 401 for ApiKey that resolves to null", async () => {
      vi.mocked(findByApiKey).mockResolvedValue(null);

      const app = new Hono();
      app.use("*", requireAuth);
      app.get("/test", (c) => c.json({ ok: true }));

      const res = await app.request("/test", {
        headers: { Authorization: "ApiKey expired-key" },
      });
      expect(res.status).toBe(401);
    });

    it("returns 401 for empty ApiKey value", async () => {
      const app = new Hono();
      app.use("*", requireAuth);
      app.get("/test", (c) => c.json({ ok: true }));

      const res = await app.request("/test", {
        headers: { Authorization: "ApiKey " },
      });
      expect(res.status).toBe(401);
    });

    it("returns 401 for Bearer with empty token string", async () => {
      const app = new Hono();
      app.use("*", requireAuth);
      app.get("/test", (c) => c.json({ ok: true }));

      const res = await app.request("/test", {
        headers: { Authorization: "Bearer " },
      });
      expect(res.status).toBe(401);
    });

    it("returns 401 for malformed JWT (too many segments)", async () => {
      const app = new Hono();
      app.use("*", requireAuth);
      app.get("/test", (c) => c.json({ ok: true }));

      const res = await app.request("/test", {
        headers: { Authorization: "Bearer a.b.c.d.e" },
      });
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBe("Invalid or expired credentials");
    });

    it("returns 401 for unknown authorization scheme", async () => {
      const app = new Hono();
      app.use("*", requireAuth);
      app.get("/test", (c) => c.json({ ok: true }));

      const res = await app.request("/test", {
        headers: { Authorization: "Digest abc123" },
      });
      expect(res.status).toBe(401);
    });

    it("returns 401 for Basic auth scheme (not supported)", async () => {
      const app = new Hono();
      app.use("*", requireAuth);
      app.get("/test", (c) => c.json({ ok: true }));

      const res = await app.request("/test", {
        headers: { Authorization: "Basic dXNlcjpwYXNz" },
      });
      expect(res.status).toBe(401);
    });
  });

  describe("signToken / verifyToken (extended)", () => {
    it("signs a token that contains the correct subject claim", async () => {
      const token = await signToken("user-special");
      const userId = await verifyToken(token);
      expect(userId).toBe("user-special");
    });

    it("returns null for a completely random string", async () => {
      const result = await verifyToken("this-is-not-a-jwt");
      expect(result).toBeNull();
    });

    it("returns null for a token with tampered payload", async () => {
      const token = await signToken("user-001");
      const parts = token.split(".");
      // Tamper the payload
      parts[1] = Buffer.from('{"sub":"hacker","iat":0}').toString("base64url");
      const tampered = parts.join(".");
      const result = await verifyToken(tampered);
      expect(result).toBeNull();
    });
  });

  describe("optionalAuth (extended)", () => {
    it("sets user to null for empty Bearer token", async () => {
      const app = new Hono();
      app.use("*", optionalAuth);
      app.get("/test", (c) => {
        const user = c.get("user");
        return c.json({ user });
      });

      const res = await app.request("/test", {
        headers: { Authorization: "Bearer " },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.user).toBeNull();
    });

    it("sets user to null for ApiKey that resolves to null", async () => {
      vi.mocked(findByApiKey).mockResolvedValue(null);

      const app = new Hono();
      app.use("*", optionalAuth);
      app.get("/test", (c) => {
        const user = c.get("user");
        return c.json({ user });
      });

      const res = await app.request("/test", {
        headers: { Authorization: "ApiKey nonexistent-key" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.user).toBeNull();
    });
  });
});
