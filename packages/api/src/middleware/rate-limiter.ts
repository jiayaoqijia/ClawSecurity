import type { MiddlewareHandler } from "hono";

export interface RateLimitStore {
  /** Get current count and reset time for a key. Returns null if no entry exists or is expired. */
  get(key: string): Promise<{ count: number; resetAt: number } | null>;
  /** Increment the counter for a key, creating it if needed. Returns updated count and resetAt. */
  increment(key: string, windowMs: number): Promise<{ count: number; resetAt: number }>;
}

/** In-memory rate limit store (default). */
export class MemoryRateLimitStore implements RateLimitStore {
  private store = new Map<string, { count: number; resetAt: number }>();
  private cleanupTimer: ReturnType<typeof setInterval>;

  constructor(windowMs: number) {
    this.cleanupTimer = setInterval(() => {
      const now = Date.now();
      for (const [key, entry] of this.store) {
        if (now >= entry.resetAt) {
          this.store.delete(key);
        }
      }
    }, windowMs);
    if (this.cleanupTimer.unref) {
      this.cleanupTimer.unref();
    }
  }

  async get(key: string): Promise<{ count: number; resetAt: number } | null> {
    const entry = this.store.get(key);
    if (!entry || Date.now() >= entry.resetAt) return null;
    return entry;
  }

  async increment(key: string, windowMs: number): Promise<{ count: number; resetAt: number }> {
    const now = Date.now();
    const entry = this.store.get(key);
    if (!entry || now >= entry.resetAt) {
      const newEntry = { count: 1, resetAt: now + windowMs };
      this.store.set(key, newEntry);
      return newEntry;
    }
    entry.count += 1;
    return entry;
  }

  destroy(): void {
    clearInterval(this.cleanupTimer);
    this.store.clear();
  }
}

/** Redis-backed rate limit store. Falls back to memory if Redis is unavailable. */
export class RedisRateLimitStore implements RateLimitStore {
  private fallback: MemoryRateLimitStore;
  private redis: RedisLike;
  private prefix: string;

  constructor(redis: RedisLike, windowMs: number, prefix = "rl:") {
    this.redis = redis;
    this.prefix = prefix;
    this.fallback = new MemoryRateLimitStore(windowMs);
  }

  async get(key: string): Promise<{ count: number; resetAt: number } | null> {
    try {
      const data = await this.redis.get(this.prefix + key);
      if (!data) return null;
      const parsed = JSON.parse(data) as { count: number; resetAt: number };
      if (Date.now() >= parsed.resetAt) return null;
      return parsed;
    } catch {
      return this.fallback.get(key);
    }
  }

  async increment(key: string, windowMs: number): Promise<{ count: number; resetAt: number }> {
    try {
      const now = Date.now();
      const existing = await this.redis.get(this.prefix + key);
      let entry: { count: number; resetAt: number };

      if (!existing || Date.now() >= JSON.parse(existing).resetAt) {
        entry = { count: 1, resetAt: now + windowMs };
      } else {
        entry = JSON.parse(existing) as { count: number; resetAt: number };
        entry.count += 1;
      }

      const ttlSeconds = Math.ceil((entry.resetAt - now) / 1000);
      await this.redis.set(this.prefix + key, JSON.stringify(entry), "EX", ttlSeconds);
      return entry;
    } catch {
      return this.fallback.increment(key, windowMs);
    }
  }
}

/** Minimal Redis-like interface for the store. */
export interface RedisLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode: string, ttl: number): Promise<unknown>;
}

export interface RateLimiterOptions {
  /** Time window in milliseconds. Default: 900000 (15 minutes) */
  windowMs?: number;
  /** Max requests per window per IP. Default: 100 */
  maxRequests?: number;
  /** Custom store (e.g. RedisRateLimitStore). Defaults to in-memory. */
  store?: RateLimitStore;
}

export function rateLimiter(opts?: RateLimiterOptions): MiddlewareHandler {
  const windowMs = opts?.windowMs ?? 15 * 60 * 1000;
  const maxRequests = opts?.maxRequests ?? 100;
  const store = opts?.store ?? new MemoryRateLimitStore(windowMs);

  return async (c, next) => {
    const ip =
      c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
      c.req.header("x-real-ip") ??
      "unknown";

    const { count, resetAt } = await store.increment(ip, windowMs);

    c.header("X-RateLimit-Limit", String(maxRequests));
    c.header("X-RateLimit-Reset", String(Math.ceil(resetAt / 1000)));

    if (count > maxRequests) {
      const retryAfter = Math.ceil((resetAt - Date.now()) / 1000);
      c.header("X-RateLimit-Remaining", "0");
      c.header("Retry-After", String(retryAfter));
      return c.json(
        { error: "Too Many Requests", status: 429, retryAfter },
        429,
      );
    }

    c.header("X-RateLimit-Remaining", String(maxRequests - count));
    await next();
  };
}
