import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock the scan service
vi.mock("../services/scan-service.js", () => ({
  createScan: vi.fn(),
  getScan: vi.fn(),
  getScanFindings: vi.fn(),
}));

// Mock audit service
vi.mock("../services/audit-service.js", () => ({
  logAuditAction: vi.fn(),
}));

// Mock report service
vi.mock("../services/report-service.js", () => ({
  generateJsonReport: vi.fn(),
  generateMarkdownReport: vi.fn(),
  generateHtmlReport: vi.fn(),
}));

const {
  generateJsonReport,
  generateMarkdownReport,
  generateHtmlReport,
} = await import("../services/report-service.js");

const { scan } = await import("./scan.js");

function buildApp() {
  const app = new Hono();
  app.route("/api/v1/scan", scan);
  return app;
}

describe("scan export routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/v1/scan/:id/export", () => {
    it("returns JSON report by default", async () => {
      const mockReport = {
        scanId: "scan-001",
        repoUrl: "https://github.com/test/repo",
        summary: { critical: 1, high: 0, medium: 0, low: 0, total: 1 },
        findings: [],
      };
      vi.mocked(generateJsonReport).mockResolvedValue(mockReport);

      const res = await app.request("/api/v1/scan/scan-001/export");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.scanId).toBe("scan-001");
      expect(vi.mocked(generateJsonReport)).toHaveBeenCalledWith("scan-001");
    });

    it("returns JSON report when format=json", async () => {
      const mockReport = { scanId: "scan-001", findings: [] };
      vi.mocked(generateJsonReport).mockResolvedValue(mockReport);

      const res = await app.request("/api/v1/scan/scan-001/export?format=json");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.scanId).toBe("scan-001");
    });

    it("returns markdown report when format=markdown", async () => {
      vi.mocked(generateMarkdownReport).mockResolvedValue("# ClawSecurity Report\n...");

      const res = await app.request("/api/v1/scan/scan-001/export?format=markdown");
      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toContain("text/markdown");
      const body = await res.text();
      expect(body).toContain("# ClawSecurity Report");
    });

    it("returns HTML report when format=html", async () => {
      vi.mocked(generateHtmlReport).mockResolvedValue("<!DOCTYPE html><html>...</html>");

      const res = await app.request("/api/v1/scan/scan-001/export?format=html");
      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toContain("text/html");
      const body = await res.text();
      expect(body).toContain("<!DOCTYPE html>");
    });

    it("returns 400 for invalid format", async () => {
      const res = await app.request("/api/v1/scan/scan-001/export?format=pdf");
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("Invalid format");
    });

    it("returns 404 when JSON scan not found", async () => {
      vi.mocked(generateJsonReport).mockResolvedValue(null);

      const res = await app.request("/api/v1/scan/nonexistent/export");
      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toBe("Scan not found");
    });

    it("returns 404 when markdown scan not found", async () => {
      vi.mocked(generateMarkdownReport).mockResolvedValue(null);

      const res = await app.request("/api/v1/scan/nonexistent/export?format=markdown");
      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toBe("Scan not found");
    });

    it("returns 404 when HTML scan not found", async () => {
      vi.mocked(generateHtmlReport).mockResolvedValue(null);

      const res = await app.request("/api/v1/scan/nonexistent/export?format=html");
      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toBe("Scan not found");
    });
  });
});
