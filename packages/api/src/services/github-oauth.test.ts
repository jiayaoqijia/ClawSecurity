import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Set env vars before importing the module
process.env["GITHUB_CLIENT_ID"] = "test-client-id";
process.env["GITHUB_CLIENT_SECRET"] = "test-client-secret";
process.env["GITHUB_REDIRECT_URI"] = "http://localhost:3001/api/v1/auth/github/callback";

const {
  generateState,
  getAuthorizationUrl,
  exchangeCodeForToken,
  getGitHubUser,
} = await import("./github-oauth.js");

describe("github-oauth service", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe("generateState", () => {
    it("returns a 32-character hex string", () => {
      const state = generateState();
      expect(state).toMatch(/^[0-9a-f]{32}$/);
    });

    it("returns unique values each time", () => {
      const s1 = generateState();
      const s2 = generateState();
      expect(s1).not.toBe(s2);
    });
  });

  describe("getAuthorizationUrl", () => {
    it("returns a valid GitHub OAuth URL with client_id and state", () => {
      const url = getAuthorizationUrl("test-state-123");
      expect(url).toContain("https://github.com/login/oauth/authorize");
      expect(url).toContain("client_id=test-client-id");
      expect(url).toContain("state=test-state-123");
      expect(url).toContain("scope=read%3Auser+user%3Aemail");
    });

    it("includes redirect_uri from env", () => {
      const url = getAuthorizationUrl("state");
      expect(url).toContain("redirect_uri=http");
    });
  });

  describe("exchangeCodeForToken", () => {
    it("exchanges code for access token", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ access_token: "gho_test_token_123" }),
      });

      const token = await exchangeCodeForToken("test-code");
      expect(token).toBe("gho_test_token_123");

      expect(globalThis.fetch).toHaveBeenCalledWith(
        "https://github.com/login/oauth/access_token",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining("test-code"),
        }),
      );
    });

    it("throws on non-ok response", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({}),
      });

      await expect(exchangeCodeForToken("bad-code")).rejects.toThrow(
        "GitHub token exchange failed: 500",
      );
    });

    it("throws when response has error field", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ error: "bad_verification_code" }),
      });

      await expect(exchangeCodeForToken("expired-code")).rejects.toThrow(
        "GitHub OAuth error: bad_verification_code",
      );
    });

    it("throws when response has no access_token", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({}),
      });

      await expect(exchangeCodeForToken("code")).rejects.toThrow(
        "GitHub OAuth error: no access_token",
      );
    });
  });

  describe("getGitHubUser", () => {
    it("returns user profile from GitHub API", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          id: 12345,
          login: "testuser",
          name: "Test User",
          email: "test@example.com",
          avatar_url: "https://github.com/images/test.png",
        }),
      });

      const user = await getGitHubUser("gho_token");
      expect(user.id).toBe(12345);
      expect(user.login).toBe("testuser");
      expect(user.email).toBe("test@example.com");
      expect(user.avatar_url).toBe("https://github.com/images/test.png");

      expect(globalThis.fetch).toHaveBeenCalledWith(
        "https://api.github.com/user",
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: "Bearer gho_token",
          }),
        }),
      );
    });

    it("fetches email from /user/emails if profile has no email", async () => {
      let callCount = 0;
      globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
        callCount++;
        if (url === "https://api.github.com/user") {
          return {
            ok: true,
            json: async () => ({
              id: 99,
              login: "noemail",
              name: null,
              email: null,
              avatar_url: "https://github.com/images/99.png",
            }),
          };
        }
        if (url === "https://api.github.com/user/emails") {
          return {
            ok: true,
            json: async () => [
              { email: "secondary@example.com", primary: false, verified: true },
              { email: "primary@example.com", primary: true, verified: true },
            ],
          };
        }
        return { ok: false, status: 404 };
      });

      const user = await getGitHubUser("gho_token");
      expect(user.email).toBe("primary@example.com");
      expect(callCount).toBe(2);
    });

    it("throws on non-ok response", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
      });

      await expect(getGitHubUser("bad-token")).rejects.toThrow(
        "GitHub user fetch failed: 401",
      );
    });
  });
});
