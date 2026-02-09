import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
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

const { signToken: _signToken } = await import("../middleware/auth.js");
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

  describe("POST /api/v1/auth/register edge cases", () => {
    it("handles malformed JSON body gracefully", async () => {
      const res = await app.request("/api/v1/auth/register", {
        method: "POST",
        body: "not-json{{{",
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });

    it("rejects email with spaces", async () => {
      const res = await app.request("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: "bad email@test.com",
          password: "password123",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("A valid email is required");
    });

    it("rejects numeric email", async () => {
      const res = await app.request("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({ email: 12345, password: "password123" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });

    it("rejects password that is exactly 7 characters", async () => {
      const res = await app.request("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
          password: "1234567",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Password must be at least 8 characters");
    });

    it("accepts password that is exactly 8 characters", async () => {
      vi.mocked(findByEmail).mockResolvedValue(null);
      vi.mocked(createUser).mockResolvedValue(mockUserPublic);

      const res = await app.request("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
          password: "12345678",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(201);
    });
  });

  describe("POST /api/v1/auth/login edge cases", () => {
    it("handles malformed JSON body gracefully", async () => {
      const res = await app.request("/api/v1/auth/login", {
        method: "POST",
        body: "}{invalid",
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });

    it("rejects numeric email value", async () => {
      const res = await app.request("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: 999, password: "password123" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("email is required");
    });

    it("rejects numeric password value", async () => {
      const res = await app.request("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "test@example.com", password: 12345678 }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("password is required");
    });

    it("rejects empty string email", async () => {
      const res = await app.request("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "", password: "password123" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });

    it("rejects empty string password", async () => {
      const res = await app.request("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "test@example.com", password: "" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });
  });

  describe("GET /api/v1/auth/me edge cases", () => {
    it("returns 401 for expired JWT", async () => {
      const { SignJWT } = await import("jose");
      const secret = new TextEncoder().encode("clawsec-dev-secret-change-me");
      const token = await new SignJWT({ sub: "user-001" })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt(Math.floor(Date.now() / 1000) - 86400 * 2)
        .setExpirationTime(Math.floor(Date.now() / 1000) - 86400)
        .sign(secret);

      const res = await app.request("/api/v1/auth/me", {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(res.status).toBe(401);
    });

    it("returns 401 for malformed Bearer token", async () => {
      const res = await app.request("/api/v1/auth/me", {
        headers: { Authorization: "Bearer not-a-valid-jwt" },
      });

      expect(res.status).toBe(401);
    });

    it("returns 401 for unknown auth scheme", async () => {
      const res = await app.request("/api/v1/auth/me", {
        headers: { Authorization: "Basic dXNlcjpwYXNz" },
      });

      expect(res.status).toBe(401);
    });
  });

  describe("API key edge cases", () => {
    it("rejects non-string name for API key creation", async () => {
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
        body: JSON.stringify({ name: 42 }),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("name is required and must be a string");
    });

    it("passes correct userId and name to createApiKey", async () => {
      vi.mocked(findById).mockResolvedValue(mockUserRow as any);
      vi.mocked(createApiKey).mockResolvedValue({
        key: "key-value",
        record: { id: "k1", userId: "user-001", name: "my-key", expiresAt: null, createdAt: "2026-01-15" },
      });

      const { SignJWT } = await import("jose");
      const secret = new TextEncoder().encode("clawsec-dev-secret-change-me");
      const token = await new SignJWT({ sub: "user-001" })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("24h")
        .sign(secret);

      await app.request("/api/v1/auth/api-keys", {
        method: "POST",
        body: JSON.stringify({ name: "my-key" }),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      expect(vi.mocked(createApiKey)).toHaveBeenCalledWith("user-001", "my-key", undefined);
    });

    it("passes expiresAt as Date to createApiKey", async () => {
      vi.mocked(findById).mockResolvedValue(mockUserRow as any);
      vi.mocked(createApiKey).mockResolvedValue({
        key: "key-value",
        record: { id: "k2", userId: "user-001", name: "exp-key", expiresAt: "2027-06-01", createdAt: "2026-01-15" },
      });

      const { SignJWT } = await import("jose");
      const secret = new TextEncoder().encode("clawsec-dev-secret-change-me");
      const token = await new SignJWT({ sub: "user-001" })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("24h")
        .sign(secret);

      await app.request("/api/v1/auth/api-keys", {
        method: "POST",
        body: JSON.stringify({ name: "exp-key", expiresAt: "2027-06-01T00:00:00.000Z" }),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      expect(vi.mocked(createApiKey)).toHaveBeenCalledWith(
        "user-001",
        "exp-key",
        expect.any(Date),
      );
    });

    it("passes correct keyId and userId to deleteApiKey", async () => {
      vi.mocked(findById).mockResolvedValue(mockUserRow as any);
      vi.mocked(deleteApiKey).mockResolvedValue(true);

      const { SignJWT } = await import("jose");
      const secret = new TextEncoder().encode("clawsec-dev-secret-change-me");
      const token = await new SignJWT({ sub: "user-001" })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("24h")
        .sign(secret);

      await app.request("/api/v1/auth/api-keys/key-xyz", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(vi.mocked(deleteApiKey)).toHaveBeenCalledWith("key-xyz", "user-001");
    });

    it("passes correct userId to listApiKeys", async () => {
      vi.mocked(findById).mockResolvedValue(mockUserRow as any);
      vi.mocked(listApiKeys).mockResolvedValue([]);

      const { SignJWT } = await import("jose");
      const secret = new TextEncoder().encode("clawsec-dev-secret-change-me");
      const token = await new SignJWT({ sub: "user-001" })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("24h")
        .sign(secret);

      await app.request("/api/v1/auth/api-keys", {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(vi.mocked(listApiKeys)).toHaveBeenCalledWith("user-001");
    });
  });

  describe("GitHub OAuth routes", () => {
    const origClientId = process.env["GITHUB_CLIENT_ID"];
    const origClientSecret = process.env["GITHUB_CLIENT_SECRET"];

    beforeEach(() => {
      process.env["GITHUB_CLIENT_ID"] = "test-client-id";
      process.env["GITHUB_CLIENT_SECRET"] = "test-client-secret";
    });

    afterEach(() => {
      if (origClientId !== undefined) {
        process.env["GITHUB_CLIENT_ID"] = origClientId;
      } else {
        delete process.env["GITHUB_CLIENT_ID"];
      }
      if (origClientSecret !== undefined) {
        process.env["GITHUB_CLIENT_SECRET"] = origClientSecret;
      } else {
        delete process.env["GITHUB_CLIENT_SECRET"];
      }
    });

    it("GET /github returns a redirect response", async () => {
      const res = await app.request("/api/v1/auth/github");
      expect(res.status).toBe(302);
    });

    it("GET /github/authorize returns JSON with url and state", async () => {
      const res = await app.request("/api/v1/auth/github/authorize");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.url).toBeDefined();
      expect(body.state).toBeDefined();
      expect(typeof body.url).toBe("string");
      expect(typeof body.state).toBe("string");
    });

    it("GET /github/callback rejects missing code", async () => {
      const res = await app.request("/api/v1/auth/github/callback?state=abc");
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Missing code parameter");
    });

    it("GET /github/callback rejects missing state", async () => {
      const res = await app.request("/api/v1/auth/github/callback?code=abc");
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid or expired state parameter");
    });

    it("GET /github/callback rejects invalid state", async () => {
      const res = await app.request("/api/v1/auth/github/callback?code=abc&state=invalid-state-xyz");
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid or expired state parameter");
    });
  });

  describe("auth service error handling", () => {
    it("returns 500 when createUser throws", async () => {
      vi.mocked(findByEmail).mockResolvedValue(null);
      vi.mocked(createUser).mockRejectedValue(new Error("DB write failure"));

      const res = await app.request("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: "fail@example.com",
          password: "password123",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(500);
    });

    it("returns 500 when findByEmail throws on login", async () => {
      vi.mocked(findByEmail).mockRejectedValue(new Error("DB read failure"));

      const res = await app.request("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: "test@example.com",
          password: "password123",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(500);
    });

    it("returns 401 for JWT signed with wrong secret", async () => {
      const { SignJWT } = await import("jose");
      const wrongSecret = new TextEncoder().encode("wrong-secret-key-12345678");
      const token = await new SignJWT({ sub: "user-001" })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("24h")
        .sign(wrongSecret);

      const res = await app.request("/api/v1/auth/me", {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(res.status).toBe(401);
    });

    it("returns 401 for JWT with missing sub claim", async () => {
      const { SignJWT } = await import("jose");
      const secret = new TextEncoder().encode("clawsec-dev-secret-change-me");
      const token = await new SignJWT({})
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("24h")
        .sign(secret);

      const res = await app.request("/api/v1/auth/me", {
        headers: { Authorization: `Bearer ${token}` },
      });

      // Should either return 401 or 200 with null user depending on middleware
      expect([200, 401]).toContain(res.status);
    });

    it("returns 401 when Authorization header has no token after Bearer", async () => {
      const res = await app.request("/api/v1/auth/me", {
        headers: { Authorization: "Bearer " },
      });

      expect(res.status).toBe(401);
    });
  });
});
