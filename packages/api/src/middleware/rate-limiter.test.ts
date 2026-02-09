import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Hono } from "hono";
import {
  rateLimiter,
  RedisRateLimitStore,
  MemoryRateLimitStore,
  type RedisLike,
} from "./rate-limiter.js";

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

  it("returns X-RateLimit-Reset header as Unix seconds", async () => {
    const now = Date.now();
    vi.setSystemTime(now);

    const app = buildApp({ maxRequests: 10, windowMs: 60_000 });
    const res = await app.request("/test");

    const resetHeader = res.headers.get("X-RateLimit-Reset");
    expect(resetHeader).toBeDefined();
    const resetEpoch = parseInt(resetHeader!, 10);
    // Should be approximately now + 60s in unix seconds
    expect(resetEpoch).toBeGreaterThanOrEqual(Math.ceil(now / 1000) + 59);
    expect(resetEpoch).toBeLessThanOrEqual(Math.ceil(now / 1000) + 61);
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

describe("RedisRateLimitStore", () => {
  function createMockRedis(): RedisLike & { data: Map<string, string> } {
    const data = new Map<string, string>();
    return {
      data,
      get: vi.fn(async (key: string) => data.get(key) ?? null),
      set: vi.fn(async (key: string, value: string) => {
        data.set(key, value);
        return "OK";
      }),
    };
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("stores and retrieves rate limit entries from Redis", async () => {
    const redis = createMockRedis();
    const store = new RedisRateLimitStore(redis, 60_000);

    const result = await store.increment("1.2.3.4", 60_000);
    expect(result.count).toBe(1);
    expect(redis.set).toHaveBeenCalled();

    const result2 = await store.increment("1.2.3.4", 60_000);
    expect(result2.count).toBe(2);
  });

  it("falls back to memory store when Redis get throws", async () => {
    const redis = createMockRedis();
    redis.get = vi.fn().mockRejectedValue(new Error("connection refused"));
    redis.set = vi.fn().mockRejectedValue(new Error("connection refused"));
    const store = new RedisRateLimitStore(redis, 60_000);

    // Should still work via fallback
    const result = await store.increment("1.2.3.4", 60_000);
    expect(result.count).toBe(1);

    const result2 = await store.increment("1.2.3.4", 60_000);
    expect(result2.count).toBe(2);
  });

  it("falls back to memory store when Redis get fails for get()", async () => {
    const redis = createMockRedis();
    redis.get = vi.fn().mockRejectedValue(new Error("connection refused"));
    const store = new RedisRateLimitStore(redis, 60_000);

    const result = await store.get("1.2.3.4");
    expect(result).toBeNull();
  });

  it("works with rateLimiter middleware using custom store", async () => {
    const redis = createMockRedis();
    const store = new RedisRateLimitStore(redis, 60_000);
    const app = buildApp({ maxRequests: 2, windowMs: 60_000, store });

    const res1 = await app.request("/test");
    expect(res1.status).toBe(200);
    expect(res1.headers.get("X-RateLimit-Remaining")).toBe("1");

    const res2 = await app.request("/test");
    expect(res2.status).toBe(200);
    expect(res2.headers.get("X-RateLimit-Remaining")).toBe("0");

    const res3 = await app.request("/test");
    expect(res3.status).toBe(429);
  });
});

describe("MemoryRateLimitStore", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns null for non-existent keys", async () => {
    const store = new MemoryRateLimitStore(60_000);
    const result = await store.get("nonexistent");
    expect(result).toBeNull();
    store.destroy();
  });

  it("returns null for expired entries", async () => {
    const store = new MemoryRateLimitStore(1000);
    await store.increment("test", 1000);
    vi.advanceTimersByTime(1100);
    const result = await store.get("test");
    expect(result).toBeNull();
    store.destroy();
  });

  it("destroy clears all entries and stops cleanup", async () => {
    const store = new MemoryRateLimitStore(60_000);
    await store.increment("test", 60_000);
    store.destroy();
    const result = await store.get("test");
    expect(result).toBeNull();
  });

  it("increments count for existing non-expired entries", async () => {
    const store = new MemoryRateLimitStore(60_000);
    const r1 = await store.increment("key", 60_000);
    expect(r1.count).toBe(1);

    const r2 = await store.increment("key", 60_000);
    expect(r2.count).toBe(2);

    const r3 = await store.increment("key", 60_000);
    expect(r3.count).toBe(3);

    // resetAt should remain the same across increments
    expect(r1.resetAt).toBe(r2.resetAt);
    expect(r2.resetAt).toBe(r3.resetAt);
    store.destroy();
  });

  it("resets count after window expires on increment", async () => {
    const store = new MemoryRateLimitStore(1000);
    const r1 = await store.increment("key", 1000);
    expect(r1.count).toBe(1);

    vi.advanceTimersByTime(1100);

    const r2 = await store.increment("key", 1000);
    expect(r2.count).toBe(1);
    // New resetAt should be later than original
    expect(r2.resetAt).toBeGreaterThan(r1.resetAt);
    store.destroy();
  });
});

describe("RedisRateLimitStore edge cases", () => {
  function createMockRedis(): RedisLike & { data: Map<string, string> } {
    const data = new Map<string, string>();
    return {
      data,
      get: vi.fn(async (key: string) => data.get(key) ?? null),
      set: vi.fn(async (key: string, value: string) => {
        data.set(key, value);
        return "OK";
      }),
    };
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses custom prefix for Redis keys", async () => {
    const redis = createMockRedis();
    const store = new RedisRateLimitStore(redis, 60_000, "custom:");

    await store.increment("1.2.3.4", 60_000);
    expect(redis.set).toHaveBeenCalledWith(
      "custom:1.2.3.4",
      expect.any(String),
      "EX",
      expect.any(Number),
    );
  });

  it("returns null for expired entries from Redis", async () => {
    const redis = createMockRedis();
    const store = new RedisRateLimitStore(redis, 1000);

    // Manually insert an expired entry into Redis mock
    const expiredEntry = JSON.stringify({
      count: 5,
      resetAt: Date.now() - 1000,
    });
    redis.data.set("rl:1.2.3.4", expiredEntry);

    const result = await store.get("1.2.3.4");
    expect(result).toBeNull();
  });

  it("returns valid entry from Redis when not expired", async () => {
    const redis = createMockRedis();
    const store = new RedisRateLimitStore(redis, 60_000);

    const validEntry = JSON.stringify({
      count: 3,
      resetAt: Date.now() + 30_000,
    });
    redis.data.set("rl:test-ip", validEntry);

    const result = await store.get("test-ip");
    expect(result).not.toBeNull();
    expect(result!.count).toBe(3);
  });

  it("creates new entry when Redis has expired data on increment", async () => {
    const redis = createMockRedis();
    const store = new RedisRateLimitStore(redis, 60_000);

    // Insert expired data
    const expiredEntry = JSON.stringify({
      count: 10,
      resetAt: Date.now() - 5000,
    });
    redis.data.set("rl:test-ip", expiredEntry);

    const result = await store.increment("test-ip", 60_000);
    expect(result.count).toBe(1); // Should start fresh
  });
});
