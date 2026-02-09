import { describe, it, expect, afterEach, vi } from "vitest";
import { Hono } from "hono";
import { securityHeaders } from "./security-headers.js";

function buildApp(opts?: Parameters<typeof securityHeaders>[0]) {
  const app = new Hono();
  app.use("*", securityHeaders(opts));
  app.get("/test", (c) => c.text("ok"));
  return app;
}

describe("securityHeaders middleware", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sets all default security headers", async () => {
    const app = buildApp();
    const res = await app.request("/test");

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Security-Policy")).toBe("default-src 'self'");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Strict-Transport-Security")).toBe(
      "max-age=31536000; includeSubDomains",
    );
    expect(res.headers.get("X-XSS-Protection")).toBe("0");
    expect(res.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("Permissions-Policy")).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
  });

  it("allows custom CSP via options", async () => {
    const app = buildApp({ csp: "default-src 'none'; script-src 'self'" });
    const res = await app.request("/test");

    expect(res.headers.get("Content-Security-Policy")).toBe(
      "default-src 'none'; script-src 'self'",
    );
  });

  it("allows custom CSP via CSP_POLICY env var", async () => {
    vi.stubEnv("CSP_POLICY", "default-src 'none'");
    const app = buildApp();
    const res = await app.request("/test");

    expect(res.headers.get("Content-Security-Policy")).toBe("default-src 'none'");
  });

  it("options CSP takes priority over env var", async () => {
    vi.stubEnv("CSP_POLICY", "from-env");
    const app = buildApp({ csp: "from-options" });
    const res = await app.request("/test");

    expect(res.headers.get("Content-Security-Policy")).toBe("from-options");
  });

  it("allows custom HSTS max-age", async () => {
    const app = buildApp({ hstsMaxAge: 86400 });
    const res = await app.request("/test");

    expect(res.headers.get("Strict-Transport-Security")).toBe(
      "max-age=86400; includeSubDomains",
    );
  });

  it("allows disabling includeSubDomains in HSTS", async () => {
    const app = buildApp({ hstsIncludeSubDomains: false });
    const res = await app.request("/test");

    expect(res.headers.get("Strict-Transport-Security")).toBe("max-age=31536000");
  });

  it("allows custom Referrer-Policy", async () => {
    const app = buildApp({ referrerPolicy: "no-referrer" });
    const res = await app.request("/test");

    expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
  });

  it("allows custom Permissions-Policy", async () => {
    const app = buildApp({ permissionsPolicy: "camera=(self)" });
    const res = await app.request("/test");

    expect(res.headers.get("Permissions-Policy")).toBe("camera=(self)");
  });

  it("sets headers on error responses too", async () => {
    const app = new Hono();
    app.use("*", securityHeaders());
    app.get("/error", () => {
      throw new Error("test error");
    });
    app.onError((_, c) => c.json({ error: "fail" }, 500));

    const res = await app.request("/error");

    expect(res.status).toBe(500);
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
  });

  it("sets X-XSS-Protection to 0 (disable browser XSS filter)", async () => {
    const app = buildApp();
    const res = await app.request("/test");

    expect(res.headers.get("X-XSS-Protection")).toBe("0");
  });

  it("sets all 7 OWASP security headers", async () => {
    const app = buildApp();
    const res = await app.request("/test");

    const expectedHeaders = [
      "Content-Security-Policy",
      "X-Content-Type-Options",
      "X-Frame-Options",
      "Strict-Transport-Security",
      "X-XSS-Protection",
      "Referrer-Policy",
      "Permissions-Policy",
    ];

    for (const header of expectedHeaders) {
      expect(res.headers.get(header)).not.toBeNull();
    }
  });

  it("uses HSTS max-age of 1 year by default", async () => {
    const app = buildApp();
    const res = await app.request("/test");

    const hsts = res.headers.get("Strict-Transport-Security");
    expect(hsts).toContain("max-age=31536000");
  });

  it("includes includeSubDomains in HSTS by default", async () => {
    const app = buildApp();
    const res = await app.request("/test");

    const hsts = res.headers.get("Strict-Transport-Security");
    expect(hsts).toContain("includeSubDomains");
  });

  it("combines custom HSTS max-age with includeSubDomains", async () => {
    const app = buildApp({ hstsMaxAge: 600 });
    const res = await app.request("/test");

    expect(res.headers.get("Strict-Transport-Security")).toBe(
      "max-age=600; includeSubDomains",
    );
  });

  it("sets X-Frame-Options to DENY", async () => {
    const app = buildApp();
    const res = await app.request("/test");

    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
  });

  it("sets default Permissions-Policy blocking camera, mic, and geolocation", async () => {
    const app = buildApp();
    const res = await app.request("/test");

    const policy = res.headers.get("Permissions-Policy");
    expect(policy).toContain("camera=()");
    expect(policy).toContain("microphone=()");
    expect(policy).toContain("geolocation=()");
  });

  it("allows setting all options at once", async () => {
    const app = buildApp({
      csp: "default-src 'none'",
      hstsMaxAge: 100,
      hstsIncludeSubDomains: false,
      referrerPolicy: "no-referrer",
      permissionsPolicy: "camera=(self)",
    });
    const res = await app.request("/test");

    expect(res.headers.get("Content-Security-Policy")).toBe("default-src 'none'");
    expect(res.headers.get("Strict-Transport-Security")).toBe("max-age=100");
    expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(res.headers.get("Permissions-Policy")).toBe("camera=(self)");
  });
});
