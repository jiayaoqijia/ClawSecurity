import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock user-service
vi.mock("../services/user-service.js", () => ({
  createUser: vi.fn(),
  findByEmail: vi.fn(),
  validatePassword: vi.fn(),
  createApiKey: vi.fn(),
  deleteApiKey: vi.fn(),
  listApiKeys: vi.fn(),
  toPublicUser: vi.fn((u: any) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    createdAt: u.createdAt,
  })),
  findById: vi.fn(),
  findByApiKey: vi.fn(),
}));

// Mock auth middleware internals (signToken)
vi.mock("../middleware/auth.js", async (importOriginal) => {
  const actual = (await importOriginal()) as any;
  return {
    ...actual,
    signToken: vi.fn(async () => "mock-jwt-token"),
  };
});

const {
  createUser,
  findByEmail,
  validatePassword,
  createApiKey,
  deleteApiKey,
  listApiKeys,
  findById,
} = await import("../services/user-service.js");

const { signToken } = await import("../middleware/auth.js");
const { auth } = await import("./auth.js");

function buildApp() {
  const app = new Hono();
  app.route("/api/v1/auth", auth);
  return app;
}

const mockUserRow = {
  id: "user-001",
  email: "test@example.com",
  passwordHash: "hashed",
  name: "Test User",
  role: "user",
  apiKey: null,
  createdAt: new Date("2026-01-15"),
  updatedAt: new Date("2026-01-15"),
};

const mockUserPublic = {
  id: "user-001",
  email: "test@example.com",
  name: "Test User",
  role: "user",
  createdAt: "2026-01-15T00:00:00.000Z",
};

describe("auth routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("POST /api/v1/auth/register", () => {
    it("registers a new user successfully", async () => {
      vi.mocked(findByEmail).mockResolvedValue(null);
      vi.mocked(createUser).mockResolvedValue(mockUserPublic);

      const res = await app.request("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
          password: "password123",
          name: "Test User",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.user.id).toBe("user-001");
      expect(body.user.email).toBe("test@example.com");
      expect(body.token).toBe("mock-jwt-token");
      expect(vi.mocked(createUser)).toHaveBeenCalledWith({
        email: "test@example.com",
        password: "password123",
        name: "Test User",
      });
    });

    it("registers without name", async () => {
      vi.mocked(findByEmail).mockResolvedValue(null);
      vi.mocked(createUser).mockResolvedValue(mockUserPublic);

      const res = await app.request("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
          password: "password123",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(201);
    });

    it("rejects missing email", async () => {
      const res = await app.request("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({ password: "password123" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("A valid email is required");
    });

    it("rejects invalid email format", async () => {
      const res = await app.request("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({ email: "not-an-email", password: "password123" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("A valid email is required");
    });

    it("rejects short password", async () => {
      const res = await app.request("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({ email: "test@example.com", password: "short" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Password must be at least 8 characters");
    });

    it("rejects missing password", async () => {
      const res = await app.request("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({ email: "test@example.com" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Password must be at least 8 characters");
    });

    it("rejects duplicate email with 409", async () => {
      vi.mocked(findByEmail).mockResolvedValue(mockUserRow as any);

      const res = await app.request("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
          password: "password123",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(409);
      const body = await res.json();
      expect(body.error).toBe("Email already registered");
    });

    it("rejects non-string name", async () => {
      const res = await app.request("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
          password: "password123",
          name: 42,
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("name must be a string");
    });
  });

  describe("POST /api/v1/auth/login", () => {
    it("logs in with valid credentials", async () => {
      vi.mocked(findByEmail).mockResolvedValue(mockUserRow as any);
      vi.mocked(validatePassword).mockResolvedValue(true);

      const res = await app.request("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
          password: "password123",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.token).toBe("mock-jwt-token");
      expect(body.user.id).toBe("user-001");
    });

    it("rejects missing email", async () => {
      const res = await app.request("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ password: "password123" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("email is required");
    });

    it("rejects missing password", async () => {
      const res = await app.request("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "test@example.com" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("password is required");
    });

    it("returns 401 for non-existent email", async () => {
      vi.mocked(findByEmail).mockResolvedValue(null);

      const res = await app.request("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: "missing@example.com",
          password: "password123",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBe("Invalid email or password");
    });

    it("returns 401 for wrong password", async () => {
      vi.mocked(findByEmail).mockResolvedValue(mockUserRow as any);
      vi.mocked(validatePassword).mockResolvedValue(false);

      const res = await app.request("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
          password: "wrongpassword",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBe("Invalid email or password");
    });
  });

  describe("GET /api/v1/auth/me", () => {
    it("returns 401 without auth header", async () => {
      const res = await app.request("/api/v1/auth/me");
      expect(res.status).toBe(401);
    });

    it("returns user for valid JWT", async () => {
      vi.mocked(findById).mockResolvedValue(mockUserRow as any);

      // Use the actual signToken to get a real token for this test
      const { signToken: realSign } = await import("../middleware/auth.js");
      // Since signToken is mocked, we need to use jose directly
      const { SignJWT } = await import("jose");
      const secret = new TextEncoder().encode("clawsec-dev-secret-change-me");
      const token = await new SignJWT({ sub: "user-001" })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("24h")
        .sign(secret);

      const res = await app.request("/api/v1/auth/me", {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.id).toBe("user-001");
    });
  });

  describe("POST /api/v1/auth/api-keys", () => {
    it("returns 401 without auth", async () => {
      const res = await app.request("/api/v1/auth/api-keys", {
        method: "POST",
        body: JSON.stringify({ name: "test-key" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(401);
    });

    it("creates an API key with valid auth", async () => {
      vi.mocked(findById).mockResolvedValue(mockUserRow as any);
      vi.mocked(createApiKey).mockResolvedValue({
        key: "raw-key-value",
        record: {
          id: "key-001",
          userId: "user-001",
          name: "test-key",
          expiresAt: null,
          createdAt: "2026-01-15T00:00:00.000Z",
        },
      });

      const { SignJWT } = await import("jose");
      const secret = new TextEncoder().encode("clawsec-dev-secret-change-me");
      const token = await new SignJWT({ sub: "user-001" })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("24h")
        .sign(secret);

      const res = await app.request("/api/v1/auth/api-keys", {
        method: "POST",
        body: JSON.stringify({ name: "test-key" }),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.key).toBe("raw-key-value");
      expect(body.record.id).toBe("key-001");
    });

    it("rejects missing name", async () => {
      vi.mocked(findById).mockResolvedValue(mockUserRow as any);

      const { SignJWT } = await import("jose");
      const secret = new TextEncoder().encode("clawsec-dev-secret-change-me");
      const token = await new SignJWT({ sub: "user-001" })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("24h")
        .sign(secret);

      const res = await app.request("/api/v1/auth/api-keys", {
        method: "POST",
        body: JSON.stringify({}),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("name is required and must be a string");
    });

    it("accepts expiresAt date", async () => {
      vi.mocked(findById).mockResolvedValue(mockUserRow as any);
      vi.mocked(createApiKey).mockResolvedValue({
        key: "raw-key",
        record: {
          id: "key-002",
          userId: "user-001",
          name: "temp-key",
          expiresAt: "2027-01-01T00:00:00.000Z",
          createdAt: "2026-01-15T00:00:00.000Z",
        },
      });

      const { SignJWT } = await import("jose");
      const secret = new TextEncoder().encode("clawsec-dev-secret-change-me");
      const token = await new SignJWT({ sub: "user-001" })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("24h")
        .sign(secret);

      const res = await app.request("/api/v1/auth/api-keys", {
        method: "POST",
        body: JSON.stringify({
          name: "temp-key",
          expiresAt: "2027-01-01T00:00:00.000Z",
        }),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      expect(res.status).toBe(201);
    });

    it("rejects invalid expiresAt", async () => {
      vi.mocked(findById).mockResolvedValue(mockUserRow as any);

      const { SignJWT } = await import("jose");
      const secret = new TextEncoder().encode("clawsec-dev-secret-change-me");
      const token = await new SignJWT({ sub: "user-001" })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("24h")
        .sign(secret);

      const res = await app.request("/api/v1/auth/api-keys", {
        method: "POST",
        body: JSON.stringify({ name: "test-key", expiresAt: "not-a-date" }),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("expiresAt must be a valid date");
    });
  });

  describe("GET /api/v1/auth/api-keys", () => {
    it("returns 401 without auth", async () => {
      const res = await app.request("/api/v1/auth/api-keys");
      expect(res.status).toBe(401);
    });

    it("lists API keys for authenticated user", async () => {
      vi.mocked(findById).mockResolvedValue(mockUserRow as any);
      vi.mocked(listApiKeys).mockResolvedValue([
        {
          id: "key-001",
          userId: "user-001",
          name: "primary",
          expiresAt: null,
          createdAt: "2026-01-15T00:00:00.000Z",
        },
      ]);

      const { SignJWT } = await import("jose");
      const secret = new TextEncoder().encode("clawsec-dev-secret-change-me");
      const token = await new SignJWT({ sub: "user-001" })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("24h")
        .sign(secret);

      const res = await app.request("/api/v1/auth/api-keys", {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(1);
      expect(body[0].name).toBe("primary");
    });
  });

  describe("DELETE /api/v1/auth/api-keys/:id", () => {
    it("returns 401 without auth", async () => {
      const res = await app.request("/api/v1/auth/api-keys/key-001", {
        method: "DELETE",
      });
      expect(res.status).toBe(401);
    });

    it("deletes an API key", async () => {
      vi.mocked(findById).mockResolvedValue(mockUserRow as any);
      vi.mocked(deleteApiKey).mockResolvedValue(true);

      const { SignJWT } = await import("jose");
      const secret = new TextEncoder().encode("clawsec-dev-secret-change-me");
      const token = await new SignJWT({ sub: "user-001" })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("24h")
        .sign(secret);

      const res = await app.request("/api/v1/auth/api-keys/key-001", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
    });

    it("returns 404 for non-existent key", async () => {
      vi.mocked(findById).mockResolvedValue(mockUserRow as any);
      vi.mocked(deleteApiKey).mockResolvedValue(false);

      const { SignJWT } = await import("jose");
      const secret = new TextEncoder().encode("clawsec-dev-secret-change-me");
      const token = await new SignJWT({ sub: "user-001" })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("24h")
        .sign(secret);

      const res = await app.request("/api/v1/auth/api-keys/nonexistent", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(res.status).toBe(404);
    });
  });
});
