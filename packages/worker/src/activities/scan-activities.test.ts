import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock execa before importing the module
vi.mock("execa", () => ({
  execa: vi.fn().mockResolvedValue({ stdout: "", stderr: "", exitCode: 0 }),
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
import { execa } from "execa";
import { scanTarget } from "@clawsec/scanner";
import { rm } from "node:fs/promises";

describe("scan-activities", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("cloneRepo", () => {
    it("should call git clone with --depth 1", async () => {
      await cloneRepo("https://github.com/test/repo.git", "/tmp/workdir");

      expect(execa).toHaveBeenCalledWith("git", [
        "clone",
        "--depth",
        "1",
        "https://github.com/test/repo.git",
        "/tmp/workdir",
      ]);
    });

    it("should propagate git clone errors", async () => {
      vi.mocked(execa).mockRejectedValueOnce(new Error("clone failed"));

      await expect(
        cloneRepo("https://bad-url.example", "/tmp/workdir"),
      ).rejects.toThrow("clone failed");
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
  });

  describe("cleanupWorkDir", () => {
    it("should remove the directory recursively", async () => {
      await cleanupWorkDir("/tmp/clawsec-scan-123");

      expect(rm).toHaveBeenCalledWith("/tmp/clawsec-scan-123", {
        recursive: true,
        force: true,
      });
    });
  });
});
