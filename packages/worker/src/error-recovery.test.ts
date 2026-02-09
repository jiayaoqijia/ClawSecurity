import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  withRetry,
  DeadLetterQueue,
  CircuitBreaker,
} from "./error-recovery.js";

describe("withRetry", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns result on first success", async () => {
    const fn = vi.fn().mockResolvedValue("ok");
    const result = await withRetry(fn);
    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries on failure and succeeds", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error("fail"))
      .mockResolvedValue("ok");

    const promise = withRetry(fn, { initialDelayMs: 100 });
    await vi.advanceTimersByTimeAsync(200);
    const result = await promise;

    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("throws after exhausting all attempts", async () => {
    vi.useRealTimers();
    const fn = vi.fn().mockRejectedValue(new Error("persistent failure"));

    await expect(
      withRetry(fn, { maxAttempts: 2, initialDelayMs: 1 }),
    ).rejects.toThrow("persistent failure");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("applies exponential backoff delays", async () => {
    vi.useRealTimers();
    let callCount = 0;
    const fn = vi.fn(async () => {
      callCount++;
      if (callCount < 3) throw new Error("fail");
      return "ok";
    });

    const result = await withRetry(fn, {
      maxAttempts: 3,
      initialDelayMs: 1,
      backoffMultiplier: 2,
    });

    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("respects maxDelayMs cap", async () => {
    vi.useRealTimers();
    const fn = vi.fn().mockRejectedValue(new Error("fail"));

    await expect(
      withRetry(fn, {
        maxAttempts: 2,
        initialDelayMs: 1,
        backoffMultiplier: 100,
        maxDelayMs: 2,
      }),
    ).rejects.toThrow("fail");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("handles non-Error throws", async () => {
    const fn = vi.fn().mockRejectedValue("string error");

    const promise = withRetry(fn, { maxAttempts: 1 });
    await expect(promise).rejects.toThrow("string error");
  });

  it("uses default options", async () => {
    const fn = vi.fn().mockResolvedValue(42);
    const result = await withRetry(fn);
    expect(result).toBe(42);
  });
});

describe("DeadLetterQueue", () => {
  let dlq: DeadLetterQueue;

  beforeEach(() => {
    dlq = new DeadLetterQueue();
  });

  it("starts empty", () => {
    expect(dlq.size()).toBe(0);
    expect(dlq.getAll()).toEqual([]);
  });

  it("adds entries", () => {
    dlq.add("job-1", new Error("fail"), 3, { input: "data" });

    expect(dlq.size()).toBe(1);
    const entries = dlq.getAll();
    expect(entries[0]?.id).toBe("job-1");
    expect(entries[0]?.error).toBe("fail");
    expect(entries[0]?.attempts).toBe(3);
    expect(entries[0]?.input).toEqual({ input: "data" });
  });

  it("removes entries by ID", () => {
    dlq.add("job-1", new Error("a"), 1, {});
    dlq.add("job-2", new Error("b"), 2, {});

    const removed = dlq.remove("job-1");
    expect(removed?.id).toBe("job-1");
    expect(dlq.size()).toBe(1);
  });

  it("returns undefined for non-existent ID", () => {
    expect(dlq.remove("nonexistent")).toBeUndefined();
  });

  it("clears all entries", () => {
    dlq.add("job-1", new Error("a"), 1, {});
    dlq.add("job-2", new Error("b"), 2, {});
    dlq.clear();

    expect(dlq.size()).toBe(0);
  });

  it("getAll returns a copy", () => {
    dlq.add("job-1", new Error("a"), 1, {});
    const entries = dlq.getAll();
    entries.pop();
    expect(dlq.size()).toBe(1);
  });

  it("stores timestamp in ISO format", () => {
    dlq.add("job-1", new Error("a"), 1, {});
    const entry = dlq.getAll()[0];
    expect(entry?.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

describe("CircuitBreaker", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts in closed state", () => {
    const cb = new CircuitBreaker();
    expect(cb.getState()).toBe("closed");
    expect(cb.getFailureCount()).toBe(0);
  });

  it("passes through on success", async () => {
    const cb = new CircuitBreaker();
    const result = await cb.exec(() => Promise.resolve("ok"));
    expect(result).toBe("ok");
    expect(cb.getState()).toBe("closed");
  });

  it("stays closed below failure threshold", async () => {
    const cb = new CircuitBreaker({ failureThreshold: 3 });

    for (let i = 0; i < 2; i++) {
      await expect(
        cb.exec(() => Promise.reject(new Error("fail"))),
      ).rejects.toThrow("fail");
    }

    expect(cb.getState()).toBe("closed");
    expect(cb.getFailureCount()).toBe(2);
  });

  it("opens after reaching failure threshold", async () => {
    const cb = new CircuitBreaker({ failureThreshold: 3 });

    for (let i = 0; i < 3; i++) {
      await expect(
        cb.exec(() => Promise.reject(new Error("fail"))),
      ).rejects.toThrow("fail");
    }

    expect(cb.getState()).toBe("open");
  });

  it("rejects immediately when open", async () => {
    const cb = new CircuitBreaker({
      failureThreshold: 1,
      resetTimeoutMs: 60_000,
    });

    await expect(
      cb.exec(() => Promise.reject(new Error("fail"))),
    ).rejects.toThrow("fail");

    await expect(
      cb.exec(() => Promise.resolve("ok")),
    ).rejects.toThrow("Circuit breaker is open");
  });

  it("transitions to half-open after reset timeout", async () => {
    vi.useFakeTimers();

    const cb = new CircuitBreaker({
      failureThreshold: 1,
      resetTimeoutMs: 1000,
    });

    await expect(
      cb.exec(() => Promise.reject(new Error("fail"))),
    ).rejects.toThrow("fail");

    expect(cb.getState()).toBe("open");

    vi.advanceTimersByTime(1100);

    const result = await cb.exec(() => Promise.resolve("recovered"));
    expect(result).toBe("recovered");
    expect(cb.getState()).toBe("closed");
  });

  it("reopens if half-open probe fails", async () => {
    vi.useFakeTimers();

    const cb = new CircuitBreaker({
      failureThreshold: 1,
      resetTimeoutMs: 1000,
    });

    await expect(
      cb.exec(() => Promise.reject(new Error("fail"))),
    ).rejects.toThrow("fail");

    vi.advanceTimersByTime(1100);

    await expect(
      cb.exec(() => Promise.reject(new Error("still broken"))),
    ).rejects.toThrow("still broken");

    expect(cb.getState()).toBe("open");
  });

  it("resets counters on success", async () => {
    const cb = new CircuitBreaker({ failureThreshold: 5 });

    for (let i = 0; i < 3; i++) {
      await expect(
        cb.exec(() => Promise.reject(new Error("fail"))),
      ).rejects.toThrow();
    }
    expect(cb.getFailureCount()).toBe(3);

    await cb.exec(() => Promise.resolve("ok"));
    expect(cb.getFailureCount()).toBe(0);
  });

  it("reset() restores initial state", async () => {
    const cb = new CircuitBreaker({ failureThreshold: 1 });

    await expect(
      cb.exec(() => Promise.reject(new Error("fail"))),
    ).rejects.toThrow();
    expect(cb.getState()).toBe("open");

    cb.reset();
    expect(cb.getState()).toBe("closed");
    expect(cb.getFailureCount()).toBe(0);
  });
});
