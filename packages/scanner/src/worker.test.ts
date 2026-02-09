import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock BullMQ
vi.mock("bullmq", () => {
  const WorkerMock = vi.fn(function (this: any, _name: string, processor: any, _opts: any) {
    this.processor = processor;
    this.on = vi.fn();
    this.close = vi.fn();
  });
  return { Worker: WorkerMock };
});

// Mock ioredis
const publishMock = vi.fn().mockResolvedValue(1);
const quitMock = vi.fn().mockResolvedValue("OK");
vi.mock("ioredis", () => {
  const RedisMock = vi.fn(function (this: any) {
    this.publish = publishMock;
    this.quit = quitMock;
  });
  return { Redis: RedisMock };
});

// Mock execa
vi.mock("execa", () => ({
  execa: vi.fn().mockResolvedValue({ stdout: "", stderr: "" }),
}));

// Mock fs/promises
vi.mock("node:fs/promises", () => ({
  mkdtemp: vi.fn().mockResolvedValue("/tmp/clawsec-scan-abc123"),
  rm: vi.fn().mockResolvedValue(undefined),
}));

// Mock orchestrator
vi.mock("./orchestrator.js", () => ({
  scanTarget: vi.fn(),
}));

const { Worker } = await import("bullmq");
const { execa } = await import("execa");
const { rm } = await import("node:fs/promises");
const { scanTarget } = await import("./orchestrator.js");
const { startScanWorker } = await import("./worker.js");

describe("startScanWorker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a BullMQ worker on the scan-jobs queue", () => {
    startScanWorker("redis://localhost:6379");

    expect(Worker).toHaveBeenCalledWith(
      "scan-jobs",
      expect.any(Function),
      expect.objectContaining({ connection: expect.anything() }),
    );
  });

  it("processes a job: clones repo, runs scan, publishes results", async () => {
    const mockResult = {
      scanId: "scan-001",
      target: "/tmp/clawsec-scan-abc123",
      timestamp: "2026-01-01T00:00:00.000Z",
      summary: { critical: 1, high: 0, medium: 0, low: 0, total: 1 },
      findings: [],
    };

    vi.mocked(scanTarget).mockResolvedValue(mockResult);

    const worker = startScanWorker("redis://localhost:6379");
    const processor = (worker as any).processor;

    const job = {
      data: { scanId: "scan-001", repoUrl: "https://github.com/test/repo" },
    };

    const result = await processor(job);

    // Verify git clone was called
    expect(execa).toHaveBeenCalledWith("git", [
      "clone",
      "--depth",
      "1",
      "https://github.com/test/repo",
      "/tmp/clawsec-scan-abc123",
    ]);

    // Verify orchestrator was called
    expect(scanTarget).toHaveBeenCalledWith("/tmp/clawsec-scan-abc123", {
      engines: undefined,
      scanId: "scan-001",
    });

    // Verify progress was published
    expect(publishMock).toHaveBeenCalledWith(
      "scan:scan-001",
      expect.stringContaining('"status":"cloning"'),
    );
    expect(publishMock).toHaveBeenCalledWith(
      "scan:scan-001",
      expect.stringContaining('"status":"scanning"'),
    );
    expect(publishMock).toHaveBeenCalledWith(
      "scan:scan-001",
      expect.stringContaining('"type":"complete"'),
    );

    expect(result).toEqual(mockResult);
  });

  it("cleans up workDir on success", async () => {
    vi.mocked(scanTarget).mockResolvedValue({
      scanId: "scan-002",
      target: "/tmp/test",
      timestamp: "",
      summary: { critical: 0, high: 0, medium: 0, low: 0, total: 0 },
      findings: [],
    });

    const worker = startScanWorker("redis://localhost:6379");
    const processor = (worker as any).processor;

    await processor({
      data: { scanId: "scan-002", repoUrl: "https://github.com/t/r" },
    });

    expect(rm).toHaveBeenCalledWith("/tmp/clawsec-scan-abc123", {
      recursive: true,
      force: true,
    });
  });

  it("cleans up workDir and publishes error on failure", async () => {
    vi.mocked(scanTarget).mockRejectedValue(new Error("Scan engine crashed"));

    const worker = startScanWorker("redis://localhost:6379");
    const processor = (worker as any).processor;

    const job = {
      data: { scanId: "scan-fail", repoUrl: "https://github.com/t/r" },
    };

    await expect(processor(job)).rejects.toThrow("Scan engine crashed");

    // Error was published
    expect(publishMock).toHaveBeenCalledWith(
      "scan:scan-fail",
      expect.stringContaining('"type":"error"'),
    );
    expect(publishMock).toHaveBeenCalledWith(
      "scan:scan-fail",
      expect.stringContaining("Scan engine crashed"),
    );

    // Cleanup still happened
    expect(rm).toHaveBeenCalledWith("/tmp/clawsec-scan-abc123", {
      recursive: true,
      force: true,
    });
  });

  it("passes engine list through to orchestrator", async () => {
    vi.mocked(scanTarget).mockResolvedValue({
      scanId: "scan-003",
      target: "/tmp/test",
      timestamp: "",
      summary: { critical: 0, high: 0, medium: 0, low: 0, total: 0 },
      findings: [],
    });

    const worker = startScanWorker("redis://localhost:6379");
    const processor = (worker as any).processor;

    await processor({
      data: {
        scanId: "scan-003",
        repoUrl: "https://github.com/t/r",
        engines: ["semgrep", "trivy"],
      },
    });

    expect(scanTarget).toHaveBeenCalledWith("/tmp/clawsec-scan-abc123", {
      engines: ["semgrep", "trivy"],
      scanId: "scan-003",
    });
  });

  it("publishes error and re-throws when git clone fails", async () => {
    vi.mocked(execa).mockRejectedValueOnce(new Error("Clone failed: 128"));

    const worker = startScanWorker("redis://localhost:6379");
    const processor = (worker as any).processor;

    const job = {
      data: { scanId: "scan-clone-fail", repoUrl: "https://github.com/bad/repo" },
    };

    await expect(processor(job)).rejects.toThrow("Clone failed: 128");

    expect(publishMock).toHaveBeenCalledWith(
      "scan:scan-clone-fail",
      expect.stringContaining("Clone failed: 128"),
    );
  });

  it("quits the publisher Redis connection in finally block", async () => {
    vi.mocked(scanTarget).mockResolvedValue({
      scanId: "scan-quit",
      target: "/tmp/test",
      timestamp: "",
      summary: { critical: 0, high: 0, medium: 0, low: 0, total: 0 },
      findings: [],
    });

    const worker = startScanWorker("redis://localhost:6379");
    const processor = (worker as any).processor;

    await processor({
      data: { scanId: "scan-quit", repoUrl: "https://github.com/t/r" },
    });

    expect(quitMock).toHaveBeenCalled();
  });
});
