import { describe, it, expect } from "vitest";
import type {
  ScanWorkflowInput,
  ScanWorkflowResult,
  FixWorkflowInput,
  FixWorkflowResult,
} from "./types.js";

describe("ScanWorkflowInput type", () => {
  it("accepts minimal input with required fields", () => {
    const input: ScanWorkflowInput = {
      scanId: "scan-001",
      repoUrl: "https://github.com/test/repo",
    };
    expect(input.scanId).toBe("scan-001");
    expect(input.repoUrl).toBe("https://github.com/test/repo");
    expect(input.engines).toBeUndefined();
  });

  it("accepts input with optional engines", () => {
    const input: ScanWorkflowInput = {
      scanId: "scan-002",
      repoUrl: "https://github.com/test/repo",
      engines: ["semgrep", "trivy"],
    };
    expect(input.engines).toEqual(["semgrep", "trivy"]);
  });

  it("accepts empty engines array", () => {
    const input: ScanWorkflowInput = {
      scanId: "scan-003",
      repoUrl: "https://github.com/test/repo",
      engines: [],
    };
    expect(input.engines).toEqual([]);
  });
});

describe("FixWorkflowInput type", () => {
  it("accepts minimal input with required fields", () => {
    const input: FixWorkflowInput = {
      fixId: "fix-001",
      findingId: "finding-001",
      scanId: "scan-001",
    };
    expect(input.fixId).toBe("fix-001");
    expect(input.findingId).toBe("finding-001");
    expect(input.scanId).toBe("scan-001");
    expect(input.finding).toBeUndefined();
  });

  it("accepts input with optional finding data", () => {
    const input: FixWorkflowInput = {
      fixId: "fix-002",
      findingId: "finding-002",
      scanId: "scan-001",
      finding: {
        engine: "semgrep",
        ruleId: "xss-001",
        severity: "high",
        filePath: "src/app.ts",
        lineNumber: 42,
        title: "XSS vulnerability",
        description: "Unsanitized input in template",
        fixAvailable: true,
        estimatedLoc: 15,
      },
    };
    expect(input.finding).toBeDefined();
    expect(input.finding!.engine).toBe("semgrep");
    expect(input.finding!.fixAvailable).toBe(true);
    expect(input.finding!.estimatedLoc).toBe(15);
  });
});

describe("ScanWorkflowResult type", () => {
  it("represents a completed scan", () => {
    const result: ScanWorkflowResult = {
      scanId: "scan-001",
      findingsCount: 7,
      status: "completed",
      duration: 45000,
    };
    expect(result.status).toBe("completed");
    expect(result.findingsCount).toBe(7);
    expect(result.duration).toBe(45000);
  });

  it("represents a failed scan", () => {
    const result: ScanWorkflowResult = {
      scanId: "scan-002",
      findingsCount: 0,
      status: "failed",
      duration: 1000,
    };
    expect(result.status).toBe("failed");
    expect(result.findingsCount).toBe(0);
  });
});

describe("FixWorkflowResult type", () => {
  it("represents a successful fix with patch", () => {
    const result: FixWorkflowResult = {
      fixId: "fix-001",
      status: "completed",
      patch: "--- a/src/app.ts\n+++ b/src/app.ts\n@@ -1,3 +1,3 @@",
      locCount: 10,
      priceCents: 10,
    };
    expect(result.status).toBe("completed");
    expect(result.patch).toContain("---");
    expect(result.locCount).toBe(10);
    expect(result.priceCents).toBe(10);
  });

  it("represents a failed fix without patch", () => {
    const result: FixWorkflowResult = {
      fixId: "fix-002",
      status: "failed",
    };
    expect(result.status).toBe("failed");
    expect(result.patch).toBeUndefined();
    expect(result.locCount).toBeUndefined();
    expect(result.priceCents).toBeUndefined();
  });

  it("has optional fields that can be zero", () => {
    const result: FixWorkflowResult = {
      fixId: "fix-003",
      status: "completed",
      patch: "",
      locCount: 0,
      priceCents: 0,
    };
    expect(result.locCount).toBe(0);
    expect(result.priceCents).toBe(0);
  });
});
