import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Hono } from "hono";
import { rateLimiter } from "./rate-limiter.js";

function buildApp(opts?: Parameters<typeof rateLimiter>[0]) {
  const app = new Hono();
  app.use("*", rateLimiter(opts));
  app.get("/test", (c) => c.text("ok"));
  return app;
}

describe("rateLimiter middleware", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows requests under the limit", async () => {
    const app = buildApp({ maxRequests: 3, windowMs: 60_000 });

    const res1 = await app.request("/test");
    expect(res1.status).toBe(200);
    expect(res1.headers.get("X-RateLimit-Limit")).toBe("3");
    expect(res1.headers.get("X-RateLimit-Remaining")).toBe("2");

    const res2 = await app.request("/test");
    expect(res2.status).toBe(200);
    expect(res2.headers.get("X-RateLimit-Remaining")).toBe("1");
  });

  it("blocks requests over the limit with 429", async () => {
    const app = buildApp({ maxRequests: 2, windowMs: 60_000 });

    await app.request("/test");
    await app.request("/test");
    const res3 = await app.request("/test");

    expect(res3.status).toBe(429);
    const body = await res3.json();
    expect(body.error).toBe("Too Many Requests");
    expect(body.status).toBe(429);
    expect(body.retryAfter).toBeGreaterThan(0);
    expect(res3.headers.get("X-RateLimit-Remaining")).toBe("0");
    expect(res3.headers.get("Retry-After")).toBeDefined();
  });

  it("resets the counter after the window expires", async () => {
    const app = buildApp({ maxRequests: 1, windowMs: 1000 });

    const res1 = await app.request("/test");
    expect(res1.status).toBe(200);

    const res2 = await app.request("/test");
    expect(res2.status).toBe(429);

    // Advance time past the window
    vi.advanceTimersByTime(1100);

    const res3 = await app.request("/test");
    expect(res3.status).toBe(200);
    expect(res3.headers.get("X-RateLimit-Remaining")).toBe("0");
  });

  it("uses x-forwarded-for header for IP identification", async () => {
    const app = buildApp({ maxRequests: 1, windowMs: 60_000 });

    // First IP hits the limit
    const res1 = await app.request("/test", {
      headers: { "x-forwarded-for": "1.2.3.4" },
    });
    expect(res1.status).toBe(200);

    const res2 = await app.request("/test", {
      headers: { "x-forwarded-for": "1.2.3.4" },
    });
    expect(res2.status).toBe(429);

    // Different IP is not rate-limited
    const res3 = await app.request("/test", {
      headers: { "x-forwarded-for": "5.6.7.8" },
    });
    expect(res3.status).toBe(200);
  });

  it("extracts first IP from x-forwarded-for with multiple IPs", async () => {
    const app = buildApp({ maxRequests: 1, windowMs: 60_000 });

    const res1 = await app.request("/test", {
      headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.1, 192.168.1.1" },
    });
    expect(res1.status).toBe(200);

    const res2 = await app.request("/test", {
      headers: { "x-forwarded-for": "1.2.3.4, 99.99.99.99" },
    });
    expect(res2.status).toBe(429);
  });

  it("uses default maxRequests of 100", async () => {
    const app = buildApp({ windowMs: 60_000 });

    const res = await app.request("/test");
    expect(res.headers.get("X-RateLimit-Limit")).toBe("100");
    expect(res.headers.get("X-RateLimit-Remaining")).toBe("99");
  });

  it("returns rate limit headers on first request", async () => {
    const app = buildApp({ maxRequests: 50, windowMs: 60_000 });
    const res = await app.request("/test");

    expect(res.headers.get("X-RateLimit-Limit")).toBe("50");
    expect(res.headers.get("X-RateLimit-Remaining")).toBe("49");
  });

  it("returns Retry-After header when rate limit exceeded", async () => {
    const app = buildApp({ maxRequests: 1, windowMs: 30_000 });

    await app.request("/test");
    const res = await app.request("/test");

    expect(res.status).toBe(429);
    const retryAfter = parseInt(res.headers.get("Retry-After") ?? "0", 10);
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(30);
  });

  it("returns retryAfter in the JSON body on 429", async () => {
    const app = buildApp({ maxRequests: 1, windowMs: 10_000 });

    await app.request("/test");
    const res = await app.request("/test");

    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.retryAfter).toBeDefined();
    expect(typeof body.retryAfter).toBe("number");
  });

  it("shows remaining count decreasing with each request", async () => {
    const app = buildApp({ maxRequests: 5, windowMs: 60_000 });

    const res1 = await app.request("/test");
    expect(res1.headers.get("X-RateLimit-Remaining")).toBe("4");

    const res2 = await app.request("/test");
    expect(res2.headers.get("X-RateLimit-Remaining")).toBe("3");

    const res3 = await app.request("/test");
    expect(res3.headers.get("X-RateLimit-Remaining")).toBe("2");
  });

  it("uses x-real-ip as fallback when x-forwarded-for is absent", async () => {
    const app = buildApp({ maxRequests: 1, windowMs: 60_000 });

    const res1 = await app.request("/test", {
      headers: { "x-real-ip": "10.0.0.1" },
    });
    expect(res1.status).toBe(200);

    const res2 = await app.request("/test", {
      headers: { "x-real-ip": "10.0.0.1" },
    });
    expect(res2.status).toBe(429);

    // Different real IP is not rate limited
    const res3 = await app.request("/test", {
      headers: { "x-real-ip": "10.0.0.2" },
    });
    expect(res3.status).toBe(200);
  });

  it("continues to return 429 for all subsequent requests over limit", async () => {
    const app = buildApp({ maxRequests: 1, windowMs: 60_000 });

    await app.request("/test");

    for (let i = 0; i < 5; i++) {
      const res = await app.request("/test");
      expect(res.status).toBe(429);
    }
  });
});
