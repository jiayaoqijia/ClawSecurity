import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Set env vars before importing the module
process.env["GOOGLE_CLIENT_ID"] = "test-google-client-id";
process.env["GOOGLE_CLIENT_SECRET"] = "test-google-client-secret";
process.env["GOOGLE_REDIRECT_URI"] = "http://localhost:3001/api/v1/auth/google/callback";

const {
  generateGoogleState,
  getGoogleAuthorizationUrl,
  exchangeGoogleCodeForToken,
  getGoogleUser,
} = await import("./google-oauth.js");

describe("google-oauth service", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe("generateGoogleState", () => {
    it("returns a 32-character hex string", () => {
      const state = generateGoogleState();
      expect(state).toMatch(/^[0-9a-f]{32}$/);
    });

    it("returns unique values each time", () => {
      const s1 = generateGoogleState();
      const s2 = generateGoogleState();
      expect(s1).not.toBe(s2);
    });
  });

  describe("getGoogleAuthorizationUrl", () => {
    it("returns a valid Google OAuth URL with client_id and state", () => {
      const url = getGoogleAuthorizationUrl("test-state-123");
      expect(url).toContain("https://accounts.google.com/o/oauth2/v2/auth");
      expect(url).toContain("client_id=test-google-client-id");
      expect(url).toContain("state=test-state-123");
      expect(url).toContain("scope=openid+email+profile");
    });

    it("includes redirect_uri from env", () => {
      const url = getGoogleAuthorizationUrl("state");
      expect(url).toContain("redirect_uri=http");
    });

    it("includes response_type=code", () => {
      const url = getGoogleAuthorizationUrl("state");
      expect(url).toContain("response_type=code");
    });

    it("requests offline access", () => {
      const url = getGoogleAuthorizationUrl("state");
      expect(url).toContain("access_type=offline");
    });
  });

  describe("exchangeGoogleCodeForToken", () => {
    it("exchanges code for access token", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ access_token: "ya29.test_token_123" }),
      });

      const token = await exchangeGoogleCodeForToken("test-code");
      expect(token).toBe("ya29.test_token_123");

      expect(globalThis.fetch).toHaveBeenCalledWith(
        "https://oauth2.googleapis.com/token",
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
        }),
      );
    });

    it("sends correct form-encoded body", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ access_token: "ya29.token" }),
      });

      await exchangeGoogleCodeForToken("my-code");

      const call = vi.mocked(globalThis.fetch).mock.calls[0]!;
      const body = call[1]?.body as string;
      expect(body).toContain("code=my-code");
      expect(body).toContain("grant_type=authorization_code");
      expect(body).toContain("client_id=test-google-client-id");
      expect(body).toContain("client_secret=test-google-client-secret");
    });

    it("throws on non-ok response", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({}),
      });

      await expect(exchangeGoogleCodeForToken("bad-code")).rejects.toThrow(
        "Google token exchange failed: 400",
      );
    });

    it("throws when response has error field", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ error: "invalid_grant" }),
      });

      await expect(exchangeGoogleCodeForToken("expired-code")).rejects.toThrow(
        "Google OAuth error: invalid_grant",
      );
    });

    it("throws when response has no access_token", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({}),
      });

      await expect(exchangeGoogleCodeForToken("code")).rejects.toThrow(
        "Google OAuth error: no access_token",
      );
    });
  });

  describe("getGoogleUser", () => {
    it("returns user profile from Google userinfo API", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          sub: "google-uid-123",
          name: "Test User",
          email: "test@gmail.com",
          email_verified: true,
          picture: "https://lh3.googleusercontent.com/photo.jpg",
        }),
      });

      const user = await getGoogleUser("ya29.token");
      expect(user.sub).toBe("google-uid-123");
      expect(user.name).toBe("Test User");
      expect(user.email).toBe("test@gmail.com");
      expect(user.email_verified).toBe(true);
      expect(user.picture).toBe("https://lh3.googleusercontent.com/photo.jpg");

      expect(globalThis.fetch).toHaveBeenCalledWith(
        "https://www.googleapis.com/oauth2/v3/userinfo",
        expect.objectContaining({
          headers: { Authorization: "Bearer ya29.token" },
        }),
      );
    });

    it("throws on non-ok response", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
      });

      await expect(getGoogleUser("bad-token")).rejects.toThrow(
        "Google user fetch failed: 401",
      );
    });
  });
});
