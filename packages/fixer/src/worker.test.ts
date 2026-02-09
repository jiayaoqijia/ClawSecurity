import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Finding } from "@clawsec/shared";

// Mock BullMQ
vi.mock("bullmq", () => {
  const WorkerMock = vi.fn(function (this: any, _name: string, processor: any, _opts: any) {
    this.processor = processor;
    this.listeners = {} as Record<string, Function>;
    const listeners = this.listeners;
    this.on = vi.fn(function (event: string, handler: Function) {
      listeners[event] = handler;
    });
    this.close = vi.fn();
  });
  return { Worker: WorkerMock };
});

// Mock ioredis
const publishMock = vi.fn().mockResolvedValue(1);
vi.mock("ioredis", () => {
  const RedisMock = vi.fn(function (this: any) {
    this.publish = publishMock;
    this.quit = vi.fn().mockResolvedValue("OK");
  });
  return { Redis: RedisMock };
});

// Mock service
vi.mock("./service.js", () => ({
  createFix: vi.fn(),
}));

const { Worker } = await import("bullmq");
const { createFix } = await import("./service.js");
const { startFixWorker } = await import("./worker.js");

function makeFinding(overrides: Partial<Finding> = {}): Finding {
  return {
    id: "finding-001",
    scanId: "scan-001",
    engine: "semgrep",
    ruleId: "test-rule",
    severity: "high",
    filePath: "src/app.ts",
    lineNumber: 10,
    title: "Test vuln",
    description: "A test vulnerability",
    fixAvailable: true,
    estimatedLoc: 5,
    ...overrides,
  };
}

describe("startFixWorker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a BullMQ worker on the fix-jobs queue", () => {
    startFixWorker("redis://localhost:6379");

    expect(Worker).toHaveBeenCalledWith(
      "fix-jobs",
      expect.any(Function),
      expect.objectContaining({ connection: expect.anything() }),
    );
  });

  it("processes a job and publishes result via Redis pub/sub", async () => {
    const finding = makeFinding();
    const mockResult = {
      fixId: "fix-001",
      patch: "--- a/file.ts\n+++ b/file.ts",
      redactedPatch: "@@@ REDACTED @@@",
      locCount: 5,
      priceCents: 5,
      verified: false,
      confidence: "medium" as const,
    };

    vi.mocked(createFix).mockResolvedValue(mockResult);

    const worker = startFixWorker("redis://localhost:6379");
    const processor = (worker as any).processor;

    const job = {
      data: {
        fixId: "fix-001",
        findingId: "finding-001",
        filePath: "src/app.ts",
        sourceCode: "const x = eval('code');",
        finding,
      },
    };

    const result = await processor(job);

    expect(createFix).toHaveBeenCalledWith(
      finding,
      "const x = eval('code');",
      undefined,
    );

    expect(publishMock).toHaveBeenCalledWith(
      "fix-results",
      expect.stringContaining('"fixId":"fix-001"'),
    );
    expect(publishMock).toHaveBeenCalledWith(
      "fix-results",
      expect.stringContaining('"findingId":"finding-001"'),
    );

    expect(result).toEqual(mockResult);
  });

  it("passes targetDir to createFix when provided", async () => {
    const finding = makeFinding();
    vi.mocked(createFix).mockResolvedValue({
      fixId: "fix-002",
      patch: "",
      redactedPatch: "",
      locCount: 0,
      priceCents: 0,
      verified: true,
      confidence: "high",
    });

    const worker = startFixWorker("redis://localhost:6379");
    const processor = (worker as any).processor;

    await processor({
      data: {
        fixId: "fix-002",
        findingId: "finding-002",
        filePath: "src/config.ts",
        sourceCode: 'const key = "secret";',
        finding,
        targetDir: "/tmp/target",
      },
    });

    expect(createFix).toHaveBeenCalledWith(
      finding,
      'const key = "secret";',
      "/tmp/target",
    );
  });

  it("registers a failed event handler", () => {
    const worker = startFixWorker("redis://localhost:6379");
    expect((worker as any).on).toHaveBeenCalledWith("failed", expect.any(Function));
  });

  it("failed handler logs error message", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const worker = startFixWorker("redis://localhost:6379");
    const failedHandler = (worker as any).listeners["failed"];

    failedHandler({ id: "job-123" }, new Error("Something went wrong"));

    expect(consoleSpy).toHaveBeenCalledWith(
      "Fix job job-123 failed:",
      "Something went wrong",
    );

    consoleSpy.mockRestore();
  });

  it("failed handler handles missing job gracefully", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const worker = startFixWorker("redis://localhost:6379");
    const failedHandler = (worker as any).listeners["failed"];

    failedHandler(undefined, new Error("Unknown error"));

    expect(consoleSpy).toHaveBeenCalledWith(
      "Fix job unknown failed:",
      "Unknown error",
    );

    consoleSpy.mockRestore();
  });

  it("throws when createFix rejects", async () => {
    vi.mocked(createFix).mockRejectedValue(new Error("Patch generation failed"));

    const worker = startFixWorker("redis://localhost:6379");
    const processor = (worker as any).processor;

    const finding = makeFinding();
    const job = {
      data: {
        fixId: "fix-fail",
        findingId: "finding-fail",
        filePath: "src/app.ts",
        sourceCode: "code",
        finding,
      },
    };

    await expect(processor(job)).rejects.toThrow("Patch generation failed");
  });
});
