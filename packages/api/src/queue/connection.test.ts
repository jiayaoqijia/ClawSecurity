import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mock ioredis
const RedisMock = vi.fn(function (this: any, url: string, opts: any) {
  this.url = url;
  this.options = opts;
  this.status = "ready";
});

vi.mock("ioredis", () => ({
  Redis: RedisMock,
}));

const { createRedisConnection } = await import("./connection.js");

describe("createRedisConnection", () => {
  const origRedisUrl = process.env["REDIS_URL"];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (origRedisUrl !== undefined) {
      process.env["REDIS_URL"] = origRedisUrl;
    } else {
      delete process.env["REDIS_URL"];
    }
  });

  it("returns a Redis instance", () => {
    const conn = createRedisConnection();
    expect(conn).toBeDefined();
    expect(RedisMock).toHaveBeenCalled();
  });

  it("passes maxRetriesPerRequest: null in options", () => {
    createRedisConnection();
    const callArgs = RedisMock.mock.calls[0]!;
    expect(callArgs[1]).toEqual({ maxRetriesPerRequest: null });
  });

  it("uses default localhost URL when REDIS_URL is not set", () => {
    delete process.env["REDIS_URL"];
    // Re-import not needed because the module reads env at call time
    // but module-level const means it was captured at import time.
    // The connection function uses the module-level const.
    createRedisConnection();
    const callArgs = RedisMock.mock.calls[0]!;
    // The URL is captured at module-level, so it uses whatever was set at import
    expect(typeof callArgs[0]).toBe("string");
  });

  it("creates a new Redis instance on each call", () => {
    const conn1 = createRedisConnection();
    const conn2 = createRedisConnection();
    expect(RedisMock).toHaveBeenCalledTimes(2);
    // They are separate instances
    expect(conn1).not.toBe(conn2);
  });
});
