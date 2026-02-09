import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockExec, mockDestroy } = vi.hoisted(() => ({
  mockExec: vi.fn().mockResolvedValue({ stdout: "", stderr: "", exitCode: 0 }),
  mockDestroy: vi.fn().mockResolvedValue(undefined),
}));

// Mock log-publisher before importing the module
vi.mock("../log-publisher.js", () => ({
  publishLog: vi.fn(),
}));

// Mock worker load tracking
vi.mock("../worker.js", () => ({
  incrementLoad: vi.fn(),
  decrementLoad: vi.fn(),
}));

// Mock sandbox module
vi.mock("../sandbox/index.js", () => ({
  createSandboxProvider: vi.fn().mockResolvedValue({
    exec: mockExec,
    upload: vi.fn(),
    download: vi.fn(),
    destroy: mockDestroy,
  }),
}));

// Mock @clawsec/scanner
vi.mock("@clawsec/scanner", () => ({
  scanTarget: vi.fn().mockResolvedValue({
    scanId: "test-scan",
    target: "/tmp/test",
    timestamp: new Date().toISOString(),
    summary: { critical: 0, high: 1, medium: 0, low: 0, total: 1 },
    findings: [
      {
        id: "f1",
        scanId: "test-scan",
        engine: "semgrep",
        ruleId: "xss-test",
        severity: "high",
        filePath: "src/app.ts",
        lineNumber: 10,
        title: "XSS vulnerability",
        description: "Found XSS",
        fixAvailable: false,
        estimatedLoc: 5,
      },
    ],
  }),
}));

// Mock node:fs/promises
vi.mock("node:fs/promises", () => ({
  rm: vi.fn().mockResolvedValue(undefined),
}));

import { cloneRepo, runScan, cleanupWorkDir } from "./scan-activities.js";
import { scanTarget } from "@clawsec/scanner";
import { rm } from "node:fs/promises";
import { publishLog } from "../log-publisher.js";

describe("scan-activities", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("cloneRepo", () => {
    it("should call sandbox exec with git clone args", async () => {
      await cloneRepo("https://github.com/test/repo.git", "/tmp/workdir");

      expect(mockExec).toHaveBeenCalledWith("git", [
        "clone",
        "--depth",
        "1",
        "https://github.com/test/repo.git",
        "/tmp/workdir",
      ]);
    });

    it("should propagate git clone errors", async () => {
      mockExec.mockRejectedValueOnce(new Error("clone failed"));

      await expect(
        cloneRepo("https://bad-url.example", "/tmp/workdir"),
      ).rejects.toThrow("clone failed");
    });

    it("should publish logs when jobId is provided", async () => {
      await cloneRepo("https://github.com/test/repo.git", "/tmp/workdir", "job-123");

      expect(publishLog).toHaveBeenCalledWith(
        "job-123",
        "cloneRepo",
        "info",
        expect.stringContaining("Cloning"),
      );
      expect(publishLog).toHaveBeenCalledWith(
        "job-123",
        "cloneRepo",
        "info",
        "Clone completed",
      );
    });
  });

  describe("runScan", () => {
    it("should call scanTarget with the work directory", async () => {
      const result = await runScan("/tmp/workdir");

      expect(scanTarget).toHaveBeenCalledWith("/tmp/workdir", {
        engines: undefined,
      });
      expect(result.findings).toHaveLength(1);
      expect(result.findings[0]?.ruleId).toBe("xss-test");
    });

    it("should pass engines filter when provided", async () => {
      await runScan("/tmp/workdir", ["semgrep", "trivy"]);

      expect(scanTarget).toHaveBeenCalledWith("/tmp/workdir", {
        engines: ["semgrep", "trivy"],
      });
    });

    it("should publish logs when jobId is provided", async () => {
      await runScan("/tmp/workdir", undefined, "job-456");

      expect(publishLog).toHaveBeenCalledWith(
        "job-456",
        "runScan",
        "info",
        expect.stringContaining("Starting scan"),
      );
      expect(publishLog).toHaveBeenCalledWith(
        "job-456",
        "runScan",
        "info",
        expect.stringContaining("Scan complete"),
      );
    });
  });

  describe("cleanupWorkDir", () => {
    it("should remove the directory recursively and destroy sandbox", async () => {
      // Trigger sandbox creation first
      await cloneRepo("https://github.com/test/repo.git", "/tmp/clawsec-scan-123");
      vi.clearAllMocks();

      await cleanupWorkDir("/tmp/clawsec-scan-123");

      expect(mockDestroy).toHaveBeenCalled();
      expect(rm).toHaveBeenCalledWith("/tmp/clawsec-scan-123", {
        recursive: true,
        force: true,
      });
    });
  });

  describe("cloneRepo edge cases", () => {
    it("should not publish logs when jobId is not provided", async () => {
      await cloneRepo("https://github.com/test/repo.git", "/tmp/workdir");

      expect(publishLog).not.toHaveBeenCalled();
    });

    it("should handle repo URLs with authentication tokens", async () => {
      await cloneRepo("https://token@github.com/test/repo.git", "/tmp/workdir");

      expect(mockExec).toHaveBeenCalledWith("git", [
        "clone",
        "--depth",
        "1",
        "https://token@github.com/test/repo.git",
        "/tmp/workdir",
      ]);
    });
  });

  describe("runScan edge cases", () => {
    it("should not publish logs when jobId is not provided", async () => {
      await runScan("/tmp/workdir");
      expect(publishLog).not.toHaveBeenCalled();
    });

    it("should propagate scanner errors", async () => {
      vi.mocked(scanTarget).mockRejectedValueOnce(new Error("Scanner crashed"));

      await expect(runScan("/tmp/workdir")).rejects.toThrow("Scanner crashed");
    });

    it("should include engine names in log when engines are specified and jobId given", async () => {
      await runScan("/tmp/workdir", ["semgrep", "trivy"], "job-789");

      expect(publishLog).toHaveBeenCalledWith(
        "job-789",
        "runScan",
        "info",
        expect.stringContaining("semgrep, trivy"),
      );
    });

    it("should return scan result summary", async () => {
      const result = await runScan("/tmp/workdir");

      expect(result.summary.total).toBe(1);
      expect(result.summary.high).toBe(1);
      expect(result.scanId).toBe("test-scan");
    });
  });
});
