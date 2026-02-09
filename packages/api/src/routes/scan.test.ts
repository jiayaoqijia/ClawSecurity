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

const { createScan, getScan, getScanFindings } = await import(
  "../services/scan-service.js"
);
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
        { id: "f1", scanId: "scan-001", engine: null, ruleId: null, severity: "high", filePath: null, lineNumber: null, title: "XSS", description: null, owaspCategory: null, cweId: null, fixAvailable: null, estimatedLoc: null },
        { id: "f2", scanId: "scan-001", engine: null, ruleId: null, severity: "medium", filePath: null, lineNumber: null, title: "SQLi", description: null, owaspCategory: null, cweId: null, fixAvailable: null, estimatedLoc: null },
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
  });
});
