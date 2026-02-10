import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock user-service
vi.mock("../services/user-service.js", () => ({
  createUser: vi.fn(),
  findByEmail: vi.fn(),
  findByGitHubId: vi.fn(),
  createGitHubUser: vi.fn(),
  linkGitHubAccount: vi.fn(),
  findByGoogleId: vi.fn(),
  createGoogleUser: vi.fn(),
  linkGoogleAccount: vi.fn(),
  validatePassword: vi.fn(),
  createApiKey: vi.fn(),
  deleteApiKey: vi.fn(),
  listApiKeys: vi.fn(),
  toPublicUser: vi.fn((u: any) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    createdAt: u.createdAt?.toISOString?.() ?? u.createdAt ?? "",
  })),
  findById: vi.fn(),
  findByApiKey: vi.fn(),
}));

// Mock auth middleware
vi.mock("../middleware/auth.js", async (importOriginal) => {
  const actual = (await importOriginal()) as any;
  return {
    ...actual,
    signToken: vi.fn(async () => "mock-jwt-token"),
  };
});

// Mock github-oauth service (needed since auth.ts imports it)
vi.mock("../services/github-oauth.js", () => ({
  generateState: vi.fn(() => "mock-gh-state"),
  getAuthorizationUrl: vi.fn((state: string) => `https://github.com/login/oauth/authorize?state=${state}`),
  exchangeCodeForToken: vi.fn(),
  getGitHubUser: vi.fn(),
}));

// Mock google-oauth service
vi.mock("../services/google-oauth.js", () => ({
  generateGoogleState: vi.fn(() => "mock-google-state-abc123"),
  getGoogleAuthorizationUrl: vi.fn(
    (state: string) => `https://accounts.google.com/o/oauth2/v2/auth?state=${state}&client_id=test`,
  ),
  exchangeGoogleCodeForToken: vi.fn(),
  getGoogleUser: vi.fn(),
}));

const {
  findByEmail,
  findByGoogleId,
  createGoogleUser,
  linkGoogleAccount,
} = await import("../services/user-service.js");

const {
  exchangeGoogleCodeForToken,
  getGoogleUser,
} = await import("../services/google-oauth.js");

const { auth } = await import("./auth.js");

function buildApp() {
  const app = new Hono();
  app.route("/api/v1/auth", auth);
  return app;
}

const mockGoogleUser = {
  sub: "google-uid-12345",
  name: "Google User",
  email: "user@gmail.com",
  email_verified: true,
  picture: "https://lh3.googleusercontent.com/photo.jpg",
};

const mockUserRow = {
  id: "user-001",
  email: "user@gmail.com",
  passwordHash: "hashed",
  name: "Google User",
  role: "user",
  apiKey: null,
  githubId: null,
  googleId: "google-uid-12345",
  avatarUrl: "https://lh3.googleusercontent.com/photo.jpg",
  createdAt: new Date("2026-01-15"),
  updatedAt: new Date("2026-01-15"),
};

const mockUserPublic = {
  id: "user-001",
  email: "user@gmail.com",
  name: "Google User",
  role: "user",
  createdAt: "2026-01-15T00:00:00.000Z",
};

describe("Google OAuth auth routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/v1/auth/google", () => {
    it("redirects to Google authorization URL", async () => {
      const res = await app.request("/api/v1/auth/google", {
        redirect: "manual",
      });

      expect(res.status).toBe(302);
      const location = res.headers.get("Location");
      expect(location).toContain("https://accounts.google.com/o/oauth2/v2/auth");
      expect(location).toContain("mock-google-state-abc123");
    });
  });

  describe("GET /api/v1/auth/google/authorize", () => {
    it("returns JSON with authorization URL and state", async () => {
      const res = await app.request("/api/v1/auth/google/authorize");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.url).toContain("https://accounts.google.com/o/oauth2/v2/auth");
      expect(body.url).toContain("mock-google-state-abc123");
      expect(body.state).toBe("mock-google-state-abc123");
    });

    it("returns a state that can be used in callback", async () => {
      const authorizeRes = await app.request("/api/v1/auth/google/authorize");
      const { state } = await authorizeRes.json();

      vi.mocked(exchangeGoogleCodeForToken).mockResolvedValue("ya29.token");
      vi.mocked(getGoogleUser).mockResolvedValue(mockGoogleUser);
      vi.mocked(findByGoogleId).mockResolvedValue(mockUserRow as any);

      const callbackRes = await app.request(
        `/api/v1/auth/google/callback?code=valid-code&state=${state}`,
      );
      expect(callbackRes.status).toBe(200);
      const body = await callbackRes.json();
      expect(body.token).toBe("mock-jwt-token");
    });
  });

  describe("GET /api/v1/auth/google/callback", () => {
    it("returns 400 when code is missing", async () => {
      const res = await app.request("/api/v1/auth/google/callback?state=abc");
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Missing code parameter");
    });

    it("returns 400 when state is invalid", async () => {
      const res = await app.request(
        "/api/v1/auth/google/callback?code=test&state=invalid-state",
      );
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid or expired state parameter");
    });

    it("returns 502 when token exchange fails", async () => {
      await app.request("/api/v1/auth/google", { redirect: "manual" });

      vi.mocked(exchangeGoogleCodeForToken).mockRejectedValue(
        new Error("Google API error"),
      );

      const res = await app.request(
        "/api/v1/auth/google/callback?code=bad-code&state=mock-google-state-abc123",
      );
      expect(res.status).toBe(502);
      const body = await res.json();
      expect(body.error).toBe("Failed to exchange code for token");
    });

    it("returns 502 when Google user fetch fails", async () => {
      await app.request("/api/v1/auth/google", { redirect: "manual" });

      vi.mocked(exchangeGoogleCodeForToken).mockResolvedValue("ya29.token");
      vi.mocked(getGoogleUser).mockRejectedValue(new Error("API error"));

      const res = await app.request(
        "/api/v1/auth/google/callback?code=test&state=mock-google-state-abc123",
      );
      expect(res.status).toBe(502);
      const body = await res.json();
      expect(body.error).toBe("Failed to fetch Google user profile");
    });

    it("returns 400 when email is not verified", async () => {
      await app.request("/api/v1/auth/google", { redirect: "manual" });

      vi.mocked(exchangeGoogleCodeForToken).mockResolvedValue("ya29.token");
      vi.mocked(getGoogleUser).mockResolvedValue({
        ...mockGoogleUser,
        email_verified: false,
      });

      const res = await app.request(
        "/api/v1/auth/google/callback?code=test&state=mock-google-state-abc123",
      );
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Google account has no verified email");
    });

    it("logs in existing user by Google ID", async () => {
      await app.request("/api/v1/auth/google", { redirect: "manual" });

      vi.mocked(exchangeGoogleCodeForToken).mockResolvedValue("ya29.token");
      vi.mocked(getGoogleUser).mockResolvedValue(mockGoogleUser);
      vi.mocked(findByGoogleId).mockResolvedValue(mockUserRow as any);

      const res = await app.request(
        "/api/v1/auth/google/callback?code=valid-code&state=mock-google-state-abc123",
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.token).toBe("mock-jwt-token");
      expect(body.user.id).toBe("user-001");
      expect(vi.mocked(findByGoogleId)).toHaveBeenCalledWith("google-uid-12345");
    });

    it("links Google to existing user found by email", async () => {
      await app.request("/api/v1/auth/google", { redirect: "manual" });

      vi.mocked(exchangeGoogleCodeForToken).mockResolvedValue("ya29.token");
      vi.mocked(getGoogleUser).mockResolvedValue(mockGoogleUser);
      vi.mocked(findByGoogleId).mockResolvedValue(null);
      vi.mocked(findByEmail).mockResolvedValue(mockUserRow as any);

      const res = await app.request(
        "/api/v1/auth/google/callback?code=valid-code&state=mock-google-state-abc123",
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.token).toBe("mock-jwt-token");
      expect(vi.mocked(linkGoogleAccount)).toHaveBeenCalledWith(
        "user-001",
        "google-uid-12345",
        "https://lh3.googleusercontent.com/photo.jpg",
      );
    });

    it("creates new user for new Google account", async () => {
      await app.request("/api/v1/auth/google", { redirect: "manual" });

      vi.mocked(exchangeGoogleCodeForToken).mockResolvedValue("ya29.token");
      vi.mocked(getGoogleUser).mockResolvedValue(mockGoogleUser);
      vi.mocked(findByGoogleId).mockResolvedValue(null);
      vi.mocked(findByEmail).mockResolvedValue(null);
      vi.mocked(createGoogleUser).mockResolvedValue(mockUserPublic);

      const res = await app.request(
        "/api/v1/auth/google/callback?code=valid-code&state=mock-google-state-abc123",
      );
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.token).toBe("mock-jwt-token");
      expect(body.user.id).toBe("user-001");
      expect(vi.mocked(createGoogleUser)).toHaveBeenCalledWith({
        email: "user@gmail.com",
        name: "Google User",
        googleId: "google-uid-12345",
        avatarUrl: "https://lh3.googleusercontent.com/photo.jpg",
      });
    });

    it("handles null name from Google profile", async () => {
      await app.request("/api/v1/auth/google", { redirect: "manual" });

      vi.mocked(exchangeGoogleCodeForToken).mockResolvedValue("ya29.token");
      vi.mocked(getGoogleUser).mockResolvedValue({
        ...mockGoogleUser,
        name: null,
      });
      vi.mocked(findByGoogleId).mockResolvedValue(null);
      vi.mocked(findByEmail).mockResolvedValue(null);
      vi.mocked(createGoogleUser).mockResolvedValue(mockUserPublic);

      const res = await app.request(
        "/api/v1/auth/google/callback?code=valid-code&state=mock-google-state-abc123",
      );
      expect(res.status).toBe(201);
      expect(vi.mocked(createGoogleUser)).toHaveBeenCalledWith(
        expect.objectContaining({ name: null }),
      );
    });

    it("handles null picture from Google profile", async () => {
      await app.request("/api/v1/auth/google", { redirect: "manual" });

      vi.mocked(exchangeGoogleCodeForToken).mockResolvedValue("ya29.token");
      vi.mocked(getGoogleUser).mockResolvedValue({
        ...mockGoogleUser,
        picture: null,
      });
      vi.mocked(findByGoogleId).mockResolvedValue(null);
      vi.mocked(findByEmail).mockResolvedValue(null);
      vi.mocked(createGoogleUser).mockResolvedValue(mockUserPublic);

      const res = await app.request(
        "/api/v1/auth/google/callback?code=valid-code&state=mock-google-state-abc123",
      );
      expect(res.status).toBe(201);
      expect(vi.mocked(createGoogleUser)).toHaveBeenCalledWith(
        expect.objectContaining({ avatarUrl: null }),
      );
    });

    it("consumes state so it cannot be reused", async () => {
      await app.request("/api/v1/auth/google", { redirect: "manual" });

      vi.mocked(exchangeGoogleCodeForToken).mockResolvedValue("ya29.token");
      vi.mocked(getGoogleUser).mockResolvedValue(mockGoogleUser);
      vi.mocked(findByGoogleId).mockResolvedValue(mockUserRow as any);

      // First callback should succeed
      const res1 = await app.request(
        "/api/v1/auth/google/callback?code=valid-code&state=mock-google-state-abc123",
      );
      expect(res1.status).toBe(200);

      // Same state should fail (already consumed)
      const res2 = await app.request(
        "/api/v1/auth/google/callback?code=valid-code&state=mock-google-state-abc123",
      );
      expect(res2.status).toBe(400);
      const body = await res2.json();
      expect(body.error).toBe("Invalid or expired state parameter");
    });

    it("calls signToken with correct user id for new user", async () => {
      const { signToken } = await import("../middleware/auth.js");
      await app.request("/api/v1/auth/google", { redirect: "manual" });

      vi.mocked(exchangeGoogleCodeForToken).mockResolvedValue("ya29.token");
      vi.mocked(getGoogleUser).mockResolvedValue(mockGoogleUser);
      vi.mocked(findByGoogleId).mockResolvedValue(null);
      vi.mocked(findByEmail).mockResolvedValue(null);
      vi.mocked(createGoogleUser).mockResolvedValue(mockUserPublic);

      await app.request(
        "/api/v1/auth/google/callback?code=valid-code&state=mock-google-state-abc123",
      );
      expect(vi.mocked(signToken)).toHaveBeenCalledWith("user-001");
    });
  });
});
