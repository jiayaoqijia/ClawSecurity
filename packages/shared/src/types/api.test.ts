import { describe, it, expect } from "vitest";
import type {
  ScanRequest,
  ScanResponse,
  FindingResponse,
  FixPreviewResponse,
  FixPurchaseRequest,
  QuoteResponse,
} from "./api.js";

describe("ScanRequest type", () => {
  it("accepts a repoUrl string", () => {
    const req: ScanRequest = {
      repoUrl: "https://github.com/test/repo",
    };
    expect(req.repoUrl).toBe("https://github.com/test/repo");
  });
});

describe("ScanResponse type", () => {
  it("has all required fields", () => {
    const res: ScanResponse = {
      id: "scan-001",
      repoUrl: "https://github.com/test/repo",
      status: "completed",
      findingsCount: 5,
      createdAt: "2026-02-09T12:00:00.000Z",
    };
    expect(res.id).toBe("scan-001");
    expect(res.status).toBe("completed");
    expect(res.findingsCount).toBe(5);
    expect(res.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

describe("FindingResponse type", () => {
  it("has all required fields", () => {
    const finding: FindingResponse = {
      id: "find-001",
      scanId: "scan-001",
      engine: "semgrep",
      ruleId: "xss-001",
      severity: "high",
      filePath: "src/app.ts",
      lineNumber: 42,
      title: "XSS vulnerability",
      description: "Unsanitized input",
      fixAvailable: true,
      estimatedLoc: 15,
    };
    expect(finding.engine).toBe("semgrep");
    expect(finding.fixAvailable).toBe(true);
    expect(finding.estimatedLoc).toBe(15);
  });

  it("supports optional owaspCategory and cweId", () => {
    const finding: FindingResponse = {
      id: "find-002",
      scanId: "scan-001",
      engine: "trivy",
      ruleId: "cve-2024-001",
      severity: "critical",
      filePath: "package.json",
      lineNumber: 0,
      title: "Critical CVE",
      description: "Known vulnerability",
      owaspCategory: "A01:2021-Broken Access Control",
      cweId: "CWE-79",
      fixAvailable: false,
      estimatedLoc: 0,
    };
    expect(finding.owaspCategory).toBe("A01:2021-Broken Access Control");
    expect(finding.cweId).toBe("CWE-79");
  });

  it("optional fields can be undefined", () => {
    const finding: FindingResponse = {
      id: "find-003",
      scanId: "scan-001",
      engine: "osv-scanner",
      ruleId: "GHSA-001",
      severity: "medium",
      filePath: "go.mod",
      lineNumber: 5,
      title: "Dependency vulnerability",
      description: "Outdated package",
      fixAvailable: true,
      estimatedLoc: 3,
    };
    expect(finding.owaspCategory).toBeUndefined();
    expect(finding.cweId).toBeUndefined();
  });
});

describe("FixPreviewResponse type", () => {
  it("has all required fields", () => {
    const preview: FixPreviewResponse = {
      findingId: "find-001",
      redactedPatch: "--- a/file.ts\n+++ b/file.ts\n[REDACTED]",
      locCount: 10,
      priceCents: 10,
      currency: "usd",
    };
    expect(preview.redactedPatch).toContain("REDACTED");
    expect(preview.priceCents).toBe(10);
    expect(preview.currency).toBe("usd");
  });
});

describe("FixPurchaseRequest type", () => {
  it("accepts stripe payment method", () => {
    const req: FixPurchaseRequest = {
      findingId: "find-001",
      paymentMethod: "stripe",
    };
    expect(req.paymentMethod).toBe("stripe");
  });

  it("accepts crypto payment method", () => {
    const req: FixPurchaseRequest = {
      findingId: "find-002",
      paymentMethod: "crypto",
    };
    expect(req.paymentMethod).toBe("crypto");
  });
});

describe("QuoteResponse type", () => {
  it("has all required fields", () => {
    const quote: QuoteResponse = {
      fixId: "fix-001",
      locCount: 25,
      priceCents: 25,
      currency: "usd",
      previewUrl: "https://clawsecurity.io/preview/fix-001",
    };
    expect(quote.fixId).toBe("fix-001");
    expect(quote.locCount).toBe(25);
    expect(quote.previewUrl).toContain("fix-001");
  });
});
