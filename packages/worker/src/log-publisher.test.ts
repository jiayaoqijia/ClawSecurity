import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mock ioredis
const mockPublish = vi.fn().mockResolvedValue(1);
const mockDisconnect = vi.fn();

vi.mock("ioredis", () => {
  class MockRedis {
    publish = mockPublish;
    disconnect = mockDisconnect;
  }
  return { Redis: MockRedis };
});

const { publishLog, disconnectPublisher } = await import(
  "./log-publisher.js"
);

describe("publishLog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    // Reset the cached publisher between tests
    disconnectPublisher();
  });

  it("publishes a structured log entry to the correct channel", () => {
    publishLog("job-001", "scanner", "info", "Scan started");

    expect(mockPublish).toHaveBeenCalledTimes(1);
    const [channel, payload] = mockPublish.mock.calls[0]!;
    expect(channel).toBe("worker:logs:job-001");

    const entry = JSON.parse(payload);
    expect(entry.source).toBe("scanner");
    expect(entry.level).toBe("info");
    expect(entry.message).toBe("Scan started");
    expect(entry.timestamp).toBeTruthy();
  });

  it("includes ISO timestamp in the log entry", () => {
    publishLog("job-002", "fixer", "warn", "Retrying");

    const [, payload] = mockPublish.mock.calls[0]!;
    const entry = JSON.parse(payload);
    expect(entry.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("uses correct channel format with jobId", () => {
    publishLog("my-custom-job", "engine", "error", "Failed");

    const [channel] = mockPublish.mock.calls[0]!;
    expect(channel).toBe("worker:logs:my-custom-job");
  });

  it("supports all log levels", () => {
    const levels = ["info", "warn", "error", "debug"] as const;

    for (const level of levels) {
      publishLog("job-lvl", "test", level, `Message at ${level}`);
    }

    expect(mockPublish).toHaveBeenCalledTimes(4);

    for (let i = 0; i < levels.length; i++) {
      const [, payload] = mockPublish.mock.calls[i]!;
      const entry = JSON.parse(payload);
      expect(entry.level).toBe(levels[i]);
    }
  });

  it("does not throw on publish failure (best-effort)", () => {
    mockPublish.mockRejectedValueOnce(new Error("Redis down"));

    // Should not throw
    expect(() => {
      publishLog("job-err", "test", "info", "Should not crash");
    }).not.toThrow();
  });

  it("publishes message with all fields present", () => {
    publishLog("job-full", "orchestrator", "debug", "Processing step 2");

    const [, payload] = mockPublish.mock.calls[0]!;
    const entry = JSON.parse(payload);

    expect(entry).toHaveProperty("timestamp");
    expect(entry).toHaveProperty("source");
    expect(entry).toHaveProperty("level");
    expect(entry).toHaveProperty("message");
    expect(Object.keys(entry)).toHaveLength(4);
  });

  it("formats the entry as valid JSON", () => {
    publishLog("job-json", "test", "info", "Valid JSON test");

    const [, payload] = mockPublish.mock.calls[0]!;
    expect(() => JSON.parse(payload)).not.toThrow();
  });
});

describe("disconnectPublisher", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("disconnects the Redis client", () => {
    // Ensure a publisher is created
    publishLog("job-disc", "test", "info", "msg");

    disconnectPublisher();

    expect(mockDisconnect).toHaveBeenCalledTimes(1);
  });

  it("can be called multiple times safely", () => {
    publishLog("job-multi", "test", "info", "msg");

    disconnectPublisher();
    disconnectPublisher();

    // Second call should not attempt to disconnect a null publisher
    expect(mockDisconnect).toHaveBeenCalledTimes(1);
  });

  it("allows a new client to be created after disconnect", () => {
    disconnectPublisher();

    // This should create a new publisher
    publishLog("job-new", "test", "info", "After disconnect");

    expect(mockPublish).toHaveBeenCalledTimes(1);
  });
});
