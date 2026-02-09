import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock the scan service
vi.mock("../services/scan-service.js", () => ({
  createScan: vi.fn(),
  getScan: vi.fn(),
  getScanFindings: vi.fn(),
}));

// Mock audit service (fire-and-forget, no-op in tests)
vi.mock("../services/audit-service.js", () => ({
  logAuditAction: vi.fn(),
}));

// Mock report service
vi.mock("../services/report-service.js", () => ({
  generateJsonReport: vi.fn(),
  generateMarkdownReport: vi.fn(),
  generateHtmlReport: vi.fn(),
}));

const { createScan, getScan, getScanFindings } = await import(
  "../services/scan-service.js"
);
const { generateJsonReport, generateMarkdownReport, generateHtmlReport } =
  await import("../services/report-service.js");
const { scan } = await import("./scan.js");

function buildApp() {
  const app = new Hono();
  app.route("/api/v1/scan", scan);
  return app;
}

describe("scan routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("POST /api/v1/scan", () => {
    it("creates a scan with valid repoUrl", async () => {
      vi.mocked(createScan).mockResolvedValue({
        id: "scan-001",
        status: "queued",
        repoUrl: "https://github.com/test/repo",
      });

      const res = await app.request("/api/v1/scan", {
        method: "POST",
        body: JSON.stringify({ repoUrl: "https://github.com/test/repo" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.id).toBe("scan-001");
      expect(body.status).toBe("queued");
      expect(body.repoUrl).toBe("https://github.com/test/repo");
      expect(vi.mocked(createScan)).toHaveBeenCalledWith(
        "https://github.com/test/repo",
      );
    });

    it("accepts git@ SSH URLs", async () => {
      vi.mocked(createScan).mockResolvedValue({
        id: "scan-002",
        status: "queued",
        repoUrl: "git@github.com:test/repo.git",
      });

      const res = await app.request("/api/v1/scan", {
        method: "POST",
        body: JSON.stringify({ repoUrl: "git@github.com:test/repo.git" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(201);
    });

    it("rejects missing repoUrl with 400", async () => {
      const res = await app.request("/api/v1/scan", {
        method: "POST",
        body: JSON.stringify({}),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("repoUrl is required");
    });

    it("rejects non-string repoUrl with 400", async () => {
      const res = await app.request("/api/v1/scan", {
        method: "POST",
        body: JSON.stringify({ repoUrl: 123 }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("repoUrl is required");
    });

    it("rejects invalid URL format with 400", async () => {
      const res = await app.request("/api/v1/scan", {
        method: "POST",
        body: JSON.stringify({ repoUrl: "not-a-valid-url" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid repository URL");
    });

    it("rejects http:// URLs (only https:// and git@ allowed)", async () => {
      const res = await app.request("/api/v1/scan", {
        method: "POST",
        body: JSON.stringify({ repoUrl: "http://github.com/test/repo" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });
  });

  describe("GET /api/v1/scan/:id", () => {
    it("returns scan details for valid ID", async () => {
      vi.mocked(getScan).mockResolvedValue({
        id: "scan-001",
        repoUrl: "https://github.com/test/repo",
        status: "completed",
        findingsCount: 5,
        createdAt: "2026-01-15T00:00:00.000Z",
      });

      const res = await app.request("/api/v1/scan/scan-001");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.id).toBe("scan-001");
      expect(body.findingsCount).toBe(5);
      expect(body.status).toBe("completed");
      expect(vi.mocked(getScan)).toHaveBeenCalledWith("scan-001");
    });

    it("returns 404 for non-existent scan", async () => {
      vi.mocked(getScan).mockResolvedValue(null);

      const res = await app.request("/api/v1/scan/nonexistent");

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toBe("Scan not found");
    });
  });

  describe("GET /api/v1/scan/:id/findings", () => {
    it("returns findings list", async () => {
      const mockFindings = [
        { id: "f1", scanId: "scan-001", engine: null, ruleId: null, severity: "high", filePath: null, lineNumber: null, title: "XSS", description: null, owaspCategory: null, cweId: null, fixAvailable: null, estimatedLoc: null, source: "cloud", fingerprint: null },
        { id: "f2", scanId: "scan-001", engine: null, ruleId: null, severity: "medium", filePath: null, lineNumber: null, title: "SQLi", description: null, owaspCategory: null, cweId: null, fixAvailable: null, estimatedLoc: null, source: "cloud", fingerprint: null },
      ];
      vi.mocked(getScanFindings).mockResolvedValue(mockFindings);

      const res = await app.request("/api/v1/scan/scan-001/findings");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(2);
      expect(vi.mocked(getScanFindings)).toHaveBeenCalledWith("scan-001", {
        severity: undefined,
        limit: undefined,
        offset: undefined,
      });
    });

    it("passes severity filter parameter", async () => {
      vi.mocked(getScanFindings).mockResolvedValue([]);

      const res = await app.request(
        "/api/v1/scan/scan-001/findings?severity=critical",
      );

      expect(res.status).toBe(200);
      expect(vi.mocked(getScanFindings)).toHaveBeenCalledWith("scan-001", {
        severity: "critical",
        limit: undefined,
        offset: undefined,
      });
    });

    it("passes pagination parameters (limit and offset)", async () => {
      vi.mocked(getScanFindings).mockResolvedValue([]);

      const res = await app.request(
        "/api/v1/scan/scan-001/findings?limit=10&offset=20",
      );

      expect(res.status).toBe(200);
      expect(vi.mocked(getScanFindings)).toHaveBeenCalledWith("scan-001", {
        severity: undefined,
        limit: 10,
        offset: 20,
      });
    });

    it("combines severity filter and pagination", async () => {
      vi.mocked(getScanFindings).mockResolvedValue([]);

      const res = await app.request(
        "/api/v1/scan/scan-001/findings?severity=high&limit=5&offset=0",
      );

      expect(res.status).toBe(200);
      expect(vi.mocked(getScanFindings)).toHaveBeenCalledWith("scan-001", {
        severity: "high",
        limit: 5,
        offset: 0,
      });
    });

    it("passes only limit without offset", async () => {
      vi.mocked(getScanFindings).mockResolvedValue([]);

      const res = await app.request(
        "/api/v1/scan/scan-001/findings?limit=25",
      );

      expect(res.status).toBe(200);
      expect(vi.mocked(getScanFindings)).toHaveBeenCalledWith("scan-001", {
        severity: undefined,
        limit: 25,
        offset: undefined,
      });
    });

    it("passes only offset without limit", async () => {
      vi.mocked(getScanFindings).mockResolvedValue([]);

      const res = await app.request(
        "/api/v1/scan/scan-001/findings?offset=10",
      );

      expect(res.status).toBe(200);
      expect(vi.mocked(getScanFindings)).toHaveBeenCalledWith("scan-001", {
        severity: undefined,
        limit: undefined,
        offset: 10,
      });
    });
  });

  describe("POST /api/v1/scan (extended)", () => {
    it("accepts HTTPS GitLab URLs", async () => {
      vi.mocked(createScan).mockResolvedValue({
        id: "scan-gl",
        status: "queued",
        repoUrl: "https://gitlab.com/group/project",
      });

      const res = await app.request("/api/v1/scan", {
        method: "POST",
        body: JSON.stringify({ repoUrl: "https://gitlab.com/group/project" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(201);
    });

    it("returns 201 status code on successful creation", async () => {
      vi.mocked(createScan).mockResolvedValue({
        id: "scan-new",
        status: "queued",
        repoUrl: "https://github.com/test/repo",
      });

      const res = await app.request("/api/v1/scan", {
        method: "POST",
        body: JSON.stringify({ repoUrl: "https://github.com/test/repo" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(201);
    });

    it("rejects URLs with spaces", async () => {
      const res = await app.request("/api/v1/scan", {
        method: "POST",
        body: JSON.stringify({ repoUrl: "https://github.com/test repo" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });
  });

  describe("GET /api/v1/scan/:id (extended)", () => {
    it("returns full scan details including createdAt", async () => {
      vi.mocked(getScan).mockResolvedValue({
        id: "scan-detail",
        repoUrl: "https://github.com/test/repo",
        status: "running",
        findingsCount: 0,
        createdAt: "2026-02-01T12:00:00.000Z",
      });

      const res = await app.request("/api/v1/scan/scan-detail");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBe("running");
      expect(body.createdAt).toBe("2026-02-01T12:00:00.000Z");
    });

    it("returns queued status for new scans", async () => {
      vi.mocked(getScan).mockResolvedValue({
        id: "scan-queued",
        repoUrl: "https://github.com/test/repo",
        status: "queued",
        findingsCount: 0,
        createdAt: "2026-02-01T12:00:00.000Z",
      });

      const res = await app.request("/api/v1/scan/scan-queued");

      const body = await res.json();
      expect(body.status).toBe("queued");
    });
  });

  describe("GET /api/v1/scan/:id/export", () => {
    it("exports JSON report by default", async () => {
      vi.mocked(generateJsonReport).mockResolvedValue({
        scanId: "scan-001",
        findings: [],
        summary: { critical: 0, high: 0, medium: 0, low: 0, total: 0 },
      });

      const res = await app.request("/api/v1/scan/scan-001/export");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.scanId).toBe("scan-001");
      expect(vi.mocked(generateJsonReport)).toHaveBeenCalledWith("scan-001");
    });

    it("exports JSON report with explicit format=json", async () => {
      vi.mocked(generateJsonReport).mockResolvedValue({
        scanId: "scan-001",
        findings: [],
        summary: { critical: 0, high: 1, medium: 0, low: 0, total: 1 },
      });

      const res = await app.request("/api/v1/scan/scan-001/export?format=json");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.summary.high).toBe(1);
    });

    it("exports markdown report", async () => {
      vi.mocked(generateMarkdownReport).mockResolvedValue(
        "# Scan Report\n\n## Findings\n\nNone",
      );

      const res = await app.request(
        "/api/v1/scan/scan-001/export?format=markdown",
      );

      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toContain("text/markdown");
      const text = await res.text();
      expect(text).toContain("# Scan Report");
    });

    it("exports HTML report", async () => {
      vi.mocked(generateHtmlReport).mockResolvedValue(
        "<html><body><h1>Scan Report</h1></body></html>",
      );

      const res = await app.request(
        "/api/v1/scan/scan-001/export?format=html",
      );

      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toContain("text/html");
      const text = await res.text();
      expect(text).toContain("<h1>Scan Report</h1>");
    });

    it("rejects invalid export format with 400", async () => {
      const res = await app.request(
        "/api/v1/scan/scan-001/export?format=pdf",
      );

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid format. Use json, markdown, or html");
    });

    it("returns 404 when scan not found for JSON export", async () => {
      vi.mocked(generateJsonReport).mockResolvedValue(null);

      const res = await app.request(
        "/api/v1/scan/nonexistent/export?format=json",
      );

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toBe("Scan not found");
    });

    it("returns 404 when scan not found for markdown export", async () => {
      vi.mocked(generateMarkdownReport).mockResolvedValue(null);

      const res = await app.request(
        "/api/v1/scan/nonexistent/export?format=markdown",
      );

      expect(res.status).toBe(404);
    });

    it("returns 404 when scan not found for HTML export", async () => {
      vi.mocked(generateHtmlReport).mockResolvedValue(null);

      const res = await app.request(
        "/api/v1/scan/nonexistent/export?format=html",
      );

      expect(res.status).toBe(404);
    });
  });
});
