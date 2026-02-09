import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock user-service
vi.mock("../services/user-service.js", () => ({
  createUser: vi.fn(),
  findByEmail: vi.fn(),
  findByGitHubId: vi.fn(),
  createGitHubUser: vi.fn(),
  linkGitHubAccount: vi.fn(),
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

// Mock github-oauth service
vi.mock("../services/github-oauth.js", () => ({
  generateState: vi.fn(() => "mock-state-abc123"),
  getAuthorizationUrl: vi.fn(
    (state: string) => `https://github.com/login/oauth/authorize?state=${state}&client_id=test`,
  ),
  exchangeCodeForToken: vi.fn(),
  getGitHubUser: vi.fn(),
}));

const {
  findByEmail,
  findByGitHubId,
  createGitHubUser,
  linkGitHubAccount,
} = await import("../services/user-service.js");

const {
  exchangeCodeForToken,
  getGitHubUser,
} = await import("../services/github-oauth.js");

const { auth } = await import("./auth.js");

function buildApp() {
  const app = new Hono();
  app.route("/api/v1/auth", auth);
  return app;
}

const mockGitHubUser = {
  id: 12345,
  login: "octocat",
  name: "Octocat",
  email: "octocat@github.com",
  avatar_url: "https://github.com/images/octocat.png",
};

const mockUserRow = {
  id: "user-001",
  email: "octocat@github.com",
  passwordHash: "hashed",
  name: "Octocat",
  role: "user",
  apiKey: null,
  githubId: "12345",
  avatarUrl: "https://github.com/images/octocat.png",
  createdAt: new Date("2026-01-15"),
  updatedAt: new Date("2026-01-15"),
};

const mockUserPublic = {
  id: "user-001",
  email: "octocat@github.com",
  name: "Octocat",
  role: "user",
  createdAt: "2026-01-15T00:00:00.000Z",
};

describe("GitHub OAuth auth routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/v1/auth/github", () => {
    it("redirects to GitHub authorization URL", async () => {
      const res = await app.request("/api/v1/auth/github", {
        redirect: "manual",
      });

      expect(res.status).toBe(302);
      const location = res.headers.get("Location");
      expect(location).toContain("https://github.com/login/oauth/authorize");
      expect(location).toContain("mock-state-abc123");
    });
  });

  describe("GET /api/v1/auth/github/callback", () => {
    it("returns 400 when code is missing", async () => {
      const res = await app.request("/api/v1/auth/github/callback?state=abc");
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Missing code parameter");
    });

    it("returns 400 when state is invalid", async () => {
      const res = await app.request(
        "/api/v1/auth/github/callback?code=test&state=invalid-state",
      );
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid or expired state parameter");
    });

    it("returns 502 when token exchange fails", async () => {
      // First, initiate the flow to store a valid state
      await app.request("/api/v1/auth/github", { redirect: "manual" });

      vi.mocked(exchangeCodeForToken).mockRejectedValue(
        new Error("GitHub API error"),
      );

      const res = await app.request(
        "/api/v1/auth/github/callback?code=bad-code&state=mock-state-abc123",
      );
      expect(res.status).toBe(502);
      const body = await res.json();
      expect(body.error).toBe("Failed to exchange code for token");
    });

    it("returns 502 when GitHub user fetch fails", async () => {
      await app.request("/api/v1/auth/github", { redirect: "manual" });

      vi.mocked(exchangeCodeForToken).mockResolvedValue("gho_token");
      vi.mocked(getGitHubUser).mockRejectedValue(new Error("API error"));

      const res = await app.request(
        "/api/v1/auth/github/callback?code=test&state=mock-state-abc123",
      );
      expect(res.status).toBe(502);
      const body = await res.json();
      expect(body.error).toBe("Failed to fetch GitHub user profile");
    });

    it("returns 400 when GitHub user has no email", async () => {
      await app.request("/api/v1/auth/github", { redirect: "manual" });

      vi.mocked(exchangeCodeForToken).mockResolvedValue("gho_token");
      vi.mocked(getGitHubUser).mockResolvedValue({
        ...mockGitHubUser,
        email: null,
      });

      const res = await app.request(
        "/api/v1/auth/github/callback?code=test&state=mock-state-abc123",
      );
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("GitHub account has no verified email");
    });

    it("logs in existing user by GitHub ID", async () => {
      await app.request("/api/v1/auth/github", { redirect: "manual" });

      vi.mocked(exchangeCodeForToken).mockResolvedValue("gho_token");
      vi.mocked(getGitHubUser).mockResolvedValue(mockGitHubUser);
      vi.mocked(findByGitHubId).mockResolvedValue(mockUserRow as any);

      const res = await app.request(
        "/api/v1/auth/github/callback?code=valid-code&state=mock-state-abc123",
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.token).toBe("mock-jwt-token");
      expect(body.user.id).toBe("user-001");
      expect(vi.mocked(findByGitHubId)).toHaveBeenCalledWith("12345");
    });

    it("links GitHub to existing user found by email", async () => {
      await app.request("/api/v1/auth/github", { redirect: "manual" });

      vi.mocked(exchangeCodeForToken).mockResolvedValue("gho_token");
      vi.mocked(getGitHubUser).mockResolvedValue(mockGitHubUser);
      vi.mocked(findByGitHubId).mockResolvedValue(null);
      vi.mocked(findByEmail).mockResolvedValue(mockUserRow as any);

      const res = await app.request(
        "/api/v1/auth/github/callback?code=valid-code&state=mock-state-abc123",
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.token).toBe("mock-jwt-token");
      expect(vi.mocked(linkGitHubAccount)).toHaveBeenCalledWith(
        "user-001",
        "12345",
        "https://github.com/images/octocat.png",
      );
    });

    it("creates new user for new GitHub account", async () => {
      await app.request("/api/v1/auth/github", { redirect: "manual" });

      vi.mocked(exchangeCodeForToken).mockResolvedValue("gho_token");
      vi.mocked(getGitHubUser).mockResolvedValue(mockGitHubUser);
      vi.mocked(findByGitHubId).mockResolvedValue(null);
      vi.mocked(findByEmail).mockResolvedValue(null);
      vi.mocked(createGitHubUser).mockResolvedValue(mockUserPublic);

      const res = await app.request(
        "/api/v1/auth/github/callback?code=valid-code&state=mock-state-abc123",
      );
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.token).toBe("mock-jwt-token");
      expect(body.user.id).toBe("user-001");
      expect(vi.mocked(createGitHubUser)).toHaveBeenCalledWith({
        email: "octocat@github.com",
        name: "Octocat",
        githubId: "12345",
        avatarUrl: "https://github.com/images/octocat.png",
      });
    });

    it("uses login as name when name is null", async () => {
      await app.request("/api/v1/auth/github", { redirect: "manual" });

      vi.mocked(exchangeCodeForToken).mockResolvedValue("gho_token");
      vi.mocked(getGitHubUser).mockResolvedValue({
        ...mockGitHubUser,
        name: null,
      });
      vi.mocked(findByGitHubId).mockResolvedValue(null);
      vi.mocked(findByEmail).mockResolvedValue(null);
      vi.mocked(createGitHubUser).mockResolvedValue(mockUserPublic);

      const res = await app.request(
        "/api/v1/auth/github/callback?code=valid-code&state=mock-state-abc123",
      );
      expect(res.status).toBe(201);
      expect(vi.mocked(createGitHubUser)).toHaveBeenCalledWith(
        expect.objectContaining({ name: "octocat" }),
      );
    });
  });
});
