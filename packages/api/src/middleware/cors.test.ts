import { describe, it, expect, vi, afterEach } from "vitest";
import { Hono } from "hono";
import { corsMiddleware } from "./cors.js";

function buildApp() {
  const app = new Hono();
  app.use("*", corsMiddleware());
  app.get("/test", (c) => c.text("ok"));
  return app;
}

describe("corsMiddleware", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("allows localhost:3000 by default", async () => {
    const app = buildApp();
    const res = await app.request("/test", {
      headers: { Origin: "http://localhost:3000" },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(
      "http://localhost:3000",
    );
  });

  it("blocks origins not in the allowed list", async () => {
    const app = buildApp();
    const res = await app.request("/test", {
      headers: { Origin: "http://evil.com" },
    });

    // Hono CORS middleware simply does not set the header for disallowed origins
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("reads ALLOWED_ORIGINS from env (comma-separated)", async () => {
    vi.stubEnv("ALLOWED_ORIGINS", "https://clawsecurity.com,https://app.clawsecurity.com");
    const app = buildApp();

    const res1 = await app.request("/test", {
      headers: { Origin: "https://clawsecurity.com" },
    });
    expect(res1.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://clawsecurity.com",
    );

    const res2 = await app.request("/test", {
      headers: { Origin: "https://app.clawsecurity.com" },
    });
    expect(res2.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://app.clawsecurity.com",
    );
  });

  it("responds to preflight OPTIONS with allowed methods", async () => {
    const app = buildApp();
    const res = await app.request("/test", {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3000",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type",
      },
    });

    expect(res.status).toBe(204);
    const allowMethods = res.headers.get("Access-Control-Allow-Methods");
    expect(allowMethods).toContain("GET");
    expect(allowMethods).toContain("POST");
    expect(allowMethods).toContain("DELETE");
  });

  it("exposes rate limit headers", async () => {
    const app = buildApp();
    const res = await app.request("/test", {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3000",
        "Access-Control-Request-Method": "GET",
      },
    });

    const exposed = res.headers.get("Access-Control-Expose-Headers");
    expect(exposed).toContain("X-RateLimit-Limit");
    expect(exposed).toContain("X-RateLimit-Remaining");
    expect(exposed).toContain("Retry-After");
  });

  it("allows credentials", async () => {
    const app = buildApp();
    const res = await app.request("/test", {
      headers: { Origin: "http://localhost:3000" },
    });

    expect(res.headers.get("Access-Control-Allow-Credentials")).toBe("true");
  });

  it("allows Authorization and X-API-Key headers", async () => {
    const app = buildApp();
    const res = await app.request("/test", {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3000",
        "Access-Control-Request-Method": "GET",
        "Access-Control-Request-Headers": "Authorization,X-API-Key",
      },
    });

    expect(res.status).toBe(204);
    const allowHeaders = res.headers.get("Access-Control-Allow-Headers");
    expect(allowHeaders).toContain("Authorization");
    expect(allowHeaders).toContain("X-API-Key");
  });

  it("allows Content-Type in preflight headers", async () => {
    const app = buildApp();
    const res = await app.request("/test", {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3000",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type",
      },
    });

    expect(res.status).toBe(204);
    const allowHeaders = res.headers.get("Access-Control-Allow-Headers");
    expect(allowHeaders).toContain("Content-Type");
  });

  it("blocks preflight from disallowed origin", async () => {
    const app = buildApp();
    const res = await app.request("/test", {
      method: "OPTIONS",
      headers: {
        Origin: "http://attacker.com",
        "Access-Control-Request-Method": "POST",
      },
    });

    // Hono CORS middleware does not set allow-origin for disallowed origins
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("sets Access-Control-Max-Age header on preflight", async () => {
    const app = buildApp();
    const res = await app.request("/test", {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3000",
        "Access-Control-Request-Method": "GET",
      },
    });

    expect(res.headers.get("Access-Control-Max-Age")).toBe("86400");
  });

  it("allows PUT and PATCH methods in preflight", async () => {
    const app = buildApp();
    const res = await app.request("/test", {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3000",
        "Access-Control-Request-Method": "PUT",
      },
    });

    expect(res.status).toBe(204);
    const methods = res.headers.get("Access-Control-Allow-Methods");
    expect(methods).toContain("PUT");
    expect(methods).toContain("PATCH");
  });

  it("falls back to localhost when ALLOWED_ORIGINS is empty string", async () => {
    vi.stubEnv("ALLOWED_ORIGINS", "");
    const app = buildApp();
    // Empty string is falsy, so falls back to default ["http://localhost:3000"]
    const res = await app.request("/test", {
      headers: { Origin: "http://localhost:3000" },
    });

    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(
      "http://localhost:3000",
    );
  });

  it("trims whitespace around origins from env", async () => {
    vi.stubEnv("ALLOWED_ORIGINS", "  https://clawsecurity.com  ,  https://api.clawsecurity.com  ");
    const app = buildApp();
    const res = await app.request("/test", {
      headers: { Origin: "https://clawsecurity.com" },
    });

    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://clawsecurity.com",
    );
  });
});
