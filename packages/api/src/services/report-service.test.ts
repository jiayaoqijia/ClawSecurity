import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock drizzle DB
vi.mock("../db/index.js", () => {
  const mockChain = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
  };

  return {
    db: {
      select: vi.fn(() => mockChain),
    },
  };
});

vi.mock("../db/schema.js", () => ({
  scans: { id: "id" },
  findings: { scanId: "scan_id" },
}));

const { db } = await import("../db/index.js");
const {
  generateJsonReport,
  generateMarkdownReport,
  generateHtmlReport,
} = await import("./report-service.js");

const mockScan = {
  id: "scan-001",
  repoUrl: "https://github.com/test/repo",
  status: "completed",
  findingsCount: 3,
  createdAt: new Date("2026-01-15T00:00:00.000Z"),
  updatedAt: new Date("2026-01-15T00:00:00.000Z"),
};

const mockFindings = [
  {
    id: "f1",
    scanId: "scan-001",
    engine: "semgrep",
    ruleId: "xss-dom",
    severity: "critical",
    filePath: "src/app.ts",
    lineNumber: 42,
    title: "DOM XSS Vulnerability",
    description: "User input rendered without sanitization",
    owaspCategory: "A03:2021-Injection",
    cweId: "CWE-79",
    fixAvailable: true,
    estimatedLoc: 5,
  },
  {
    id: "f2",
    scanId: "scan-001",
    engine: "trivy",
    ruleId: "CVE-2024-1234",
    severity: "high",
    filePath: "package.json",
    lineNumber: 10,
    title: "Vulnerable dependency",
    description: "Known CVE in lodash",
    owaspCategory: "A06:2021-Vulnerable Components",
    cweId: "CWE-1035",
    fixAvailable: false,
    estimatedLoc: 0,
  },
  {
    id: "f3",
    scanId: "scan-001",
    engine: "semgrep",
    ruleId: "sql-inject",
    severity: "medium",
    filePath: "src/db.ts",
    lineNumber: 88,
    title: "Potential SQL Injection",
    description: "String concatenation in query",
    owaspCategory: "A03:2021-Injection",
    cweId: "CWE-89",
    fixAvailable: true,
    estimatedLoc: 3,
  },
];

function setupDbMock(scanResult: unknown[] | null, findingsResult: unknown[]) {
  let callCount = 0;
  const mockSelect = vi.mocked(db.select);
  mockSelect.mockImplementation(() => {
    callCount++;
    const chain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockImplementation(() => {
        if (callCount === 1) return scanResult ?? [];
        return findingsResult;
      }),
      select: vi.fn().mockReturnThis(),
    };
    return chain as any;
  });
}

describe("report-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("generateJsonReport", () => {
    it("returns null for non-existent scan", async () => {
      setupDbMock([], []);
      const result = await generateJsonReport("nonexistent");
      expect(result).toBeNull();
    });

    it("returns report data with summary and findings", async () => {
      setupDbMock([mockScan], mockFindings);
      const result = await generateJsonReport("scan-001");
      expect(result).not.toBeNull();

      const report = result as any;
      expect(report.scanId).toBe("scan-001");
      expect(report.repoUrl).toBe("https://github.com/test/repo");
      expect(report.summary.critical).toBe(1);
      expect(report.summary.high).toBe(1);
      expect(report.summary.medium).toBe(1);
      expect(report.summary.low).toBe(0);
      expect(report.summary.total).toBe(3);
      expect(report.findings).toHaveLength(3);
    });
  });

  describe("generateMarkdownReport", () => {
    it("returns null for non-existent scan", async () => {
      setupDbMock([], []);
      const result = await generateMarkdownReport("nonexistent");
      expect(result).toBeNull();
    });

    it("generates valid markdown with headers and tables", async () => {
      setupDbMock([mockScan], mockFindings);
      const md = await generateMarkdownReport("scan-001");
      expect(md).not.toBeNull();

      expect(md).toContain("# ClawSecurity Report");
      expect(md).toContain("**Repository:** https://github.com/test/repo");
      expect(md).toContain("**Scan ID:** scan-001");
      expect(md).toContain("## Summary");
      expect(md).toContain("| Critical | 1 |");
      expect(md).toContain("| High     | 1 |");
      expect(md).toContain("| Medium   | 1 |");
      expect(md).toContain("| Low      | 0 |");
      expect(md).toContain("## Critical Findings");
      expect(md).toContain("### DOM XSS Vulnerability");
      expect(md).toContain("## High Findings");
      expect(md).toContain("## Medium Findings");
      expect(md).toContain("## OWASP Mapping");
      expect(md).toContain("### A03:2021-Injection");
      expect(md).toContain("### A06:2021-Vulnerable Components");
    });

    it("includes CWE and OWASP in findings", async () => {
      setupDbMock([mockScan], mockFindings);
      const md = (await generateMarkdownReport("scan-001"))!;
      expect(md).toContain("**CWE:** CWE-79");
      expect(md).toContain("**OWASP:** A03:2021-Injection");
    });
  });

  describe("generateHtmlReport", () => {
    it("returns null for non-existent scan", async () => {
      setupDbMock([], []);
      const result = await generateHtmlReport("nonexistent");
      expect(result).toBeNull();
    });

    it("generates valid self-contained HTML", async () => {
      setupDbMock([mockScan], mockFindings);
      const html = await generateHtmlReport("scan-001");
      expect(html).not.toBeNull();

      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("<html");
      expect(html).toContain("<style>");
      expect(html).toContain("ClawSecurity Report");
      expect(html).toContain("scan-001");
      expect(html).toContain("https://github.com/test/repo");
    });

    it("includes severity-colored findings table", async () => {
      setupDbMock([mockScan], mockFindings);
      const html = (await generateHtmlReport("scan-001"))!;
      expect(html).toContain("DOM XSS Vulnerability");
      expect(html).toContain("Vulnerable dependency");
      expect(html).toContain("Potential SQL Injection");
      expect(html).toContain("#dc2626"); // critical color
      expect(html).toContain("#ea580c"); // high color
    });

    it("includes OWASP mapping section", async () => {
      setupDbMock([mockScan], mockFindings);
      const html = (await generateHtmlReport("scan-001"))!;
      expect(html).toContain("OWASP Mapping");
      expect(html).toContain("A03:2021-Injection");
      expect(html).toContain("A06:2021-Vulnerable Components");
    });

    it("escapes HTML entities in user data", async () => {
      const xssFindings = [{
        ...mockFindings[0],
        title: '<script>alert("xss")</script>',
        description: 'Test <b>bold</b>',
      }];
      setupDbMock([mockScan], xssFindings);
      const html = (await generateHtmlReport("scan-001"))!;
      expect(html).not.toContain('<script>alert');
      expect(html).toContain('&lt;script&gt;');
    });

    it("handles empty findings", async () => {
      setupDbMock([mockScan], []);
      const html = (await generateHtmlReport("scan-001"))!;
      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("0</div><div class=\"label\">Total</div>");
    });

    it("uses medium color for medium severity findings", async () => {
      const mediumFindings = [{ ...mockFindings[2] }]; // medium severity
      setupDbMock([mockScan], mediumFindings);
      const html = (await generateHtmlReport("scan-001"))!;
      expect(html).toContain("#ca8a04"); // medium color
    });

    it("uses default color for unknown severity", async () => {
      const unknownFindings = [{ ...mockFindings[0], severity: "info" }];
      setupDbMock([mockScan], unknownFindings);
      const html = (await generateHtmlReport("scan-001"))!;
      expect(html).toContain("#6b7280"); // default color
    });

    it("renders N/A for findings without filePath", async () => {
      const noFileFindings = [{ ...mockFindings[0], filePath: null, lineNumber: null }];
      setupDbMock([mockScan], noFileFindings);
      const html = (await generateHtmlReport("scan-001"))!;
      expect(html).toContain("N/A:0");
    });

    it("omits OWASP section when no findings have OWASP category", async () => {
      const noOwaspFindings = [{ ...mockFindings[0], owaspCategory: null }];
      setupDbMock([mockScan], noOwaspFindings);
      const html = (await generateHtmlReport("scan-001"))!;
      expect(html).not.toContain("OWASP Mapping");
    });
  });

  describe("generateJsonReport - additional", () => {
    it("returns correct summary with only low findings", async () => {
      const lowFindings = [
        { ...mockFindings[0], severity: "low" },
        { ...mockFindings[1], severity: "low" },
      ];
      setupDbMock([mockScan], lowFindings);
      const result = (await generateJsonReport("scan-001")) as any;
      expect(result.summary.low).toBe(2);
      expect(result.summary.critical).toBe(0);
      expect(result.summary.high).toBe(0);
      expect(result.summary.total).toBe(2);
    });

    it("includes all finding fields in output", async () => {
      setupDbMock([mockScan], [mockFindings[0]]);
      const result = (await generateJsonReport("scan-001")) as any;
      const f = result.findings[0];
      expect(f.engine).toBe("semgrep");
      expect(f.ruleId).toBe("xss-dom");
      expect(f.cweId).toBe("CWE-79");
      expect(f.owaspCategory).toBe("A03:2021-Injection");
      expect(f.fixAvailable).toBe(true);
      expect(f.estimatedLoc).toBe(5);
    });
  });

  describe("generateMarkdownReport - additional", () => {
    it("shows Untitled for findings without title", async () => {
      const noTitleFindings = [{ ...mockFindings[0], title: null }];
      setupDbMock([mockScan], noTitleFindings);
      const md = (await generateMarkdownReport("scan-001"))!;
      expect(md).toContain("### Untitled");
    });

    it("omits OWASP section when no findings have OWASP", async () => {
      const noOwaspFindings = [{ ...mockFindings[0], owaspCategory: null }];
      setupDbMock([mockScan], noOwaspFindings);
      const md = (await generateMarkdownReport("scan-001"))!;
      expect(md).not.toContain("## OWASP Mapping");
    });

    it("generates markdown with empty findings", async () => {
      setupDbMock([mockScan], []);
      const md = (await generateMarkdownReport("scan-001"))!;
      expect(md).toContain("# ClawSecurity Report");
      expect(md).toContain("| **Total**| **0** |");
      expect(md).not.toContain("## Critical Findings");
    });

    it("includes description in markdown when present", async () => {
      setupDbMock([mockScan], [mockFindings[0]]);
      const md = (await generateMarkdownReport("scan-001"))!;
      expect(md).toContain("User input rendered without sanitization");
    });

    it("skips CWE line when finding has no CWE", async () => {
      const noCweFindings = [{ ...mockFindings[0], cweId: null }];
      setupDbMock([mockScan], noCweFindings);
      const md = (await generateMarkdownReport("scan-001"))!;
      expect(md).not.toContain("**CWE:**");
    });
  });
});
