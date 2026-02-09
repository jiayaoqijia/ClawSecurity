import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock DB module
vi.mock("../db/index.js", () => ({
  db: {
    insert: vi.fn(),
    select: vi.fn(),
  },
}));

// Mock schema
vi.mock("../db/schema.js", () => ({
  scans: { id: "id", repoUrl: "repoUrl", status: "status", createdAt: "createdAt" },
  findings: { id: "id", scanId: "scanId", severity: "severity" },
}));

// Mock queue
vi.mock("../queue/scan-queue.js", () => ({
  enqueueScan: vi.fn(),
}));

// Mock audit service (fire-and-forget, no-op in tests)
vi.mock("../services/audit-service.js", () => ({
  logAuditAction: vi.fn(),
}));

const { db } = await import("../db/index.js");
const { enqueueScan } = await import("../queue/scan-queue.js");
const { scan } = await import("../routes/scan.js");

function buildApp() {
  const app = new Hono();
  app.route("/api/v1/scan", scan);
  return app;
}

describe("scan pipeline (e2e)", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("POST /api/v1/scan creates a scan and enqueues it, then GET returns it", async () => {
    const mockScan = {
      id: "scan-e2e-001",
      repoUrl: "https://github.com/test/repo",
      status: "queued",
      createdAt: new Date("2026-01-15T00:00:00.000Z"),
    };

    // Mock insert -> returning
    const returningMock = vi.fn().mockResolvedValue([mockScan]);
    const valuesMock = vi.fn().mockReturnValue({ returning: returningMock });
    vi.mocked(db.insert).mockReturnValue({ values: valuesMock } as any);

    // Mock enqueueScan
    vi.mocked(enqueueScan).mockResolvedValue(undefined);

    // Step 1: POST to create scan
    const createRes = await app.request("/api/v1/scan", {
      method: "POST",
      body: JSON.stringify({ repoUrl: "https://github.com/test/repo" }),
      headers: { "Content-Type": "application/json" },
    });

    expect(createRes.status).toBe(201);
    const createBody = await createRes.json();
    expect(createBody.id).toBe("scan-e2e-001");
    expect(createBody.status).toBe("queued");
    expect(createBody.repoUrl).toBe("https://github.com/test/repo");

    // Verify the scan was enqueued
    expect(vi.mocked(enqueueScan)).toHaveBeenCalledWith(
      "scan-e2e-001",
      "https://github.com/test/repo",
    );

    // Step 2: Mock GET scan data (scan completed)
    const selectFromWhereMock = vi.fn().mockResolvedValue([
      { ...mockScan, status: "completed" },
    ]);
    const selectFromMock = vi.fn().mockReturnValue({ where: selectFromWhereMock });
    const selectMock = vi.fn().mockReturnValue({ from: selectFromMock });
    vi.mocked(db.select).mockImplementation(selectMock as any);

    const getRes = await app.request("/api/v1/scan/scan-e2e-001");
    expect(getRes.status).toBe(200);
    const getBody = await getRes.json();
    expect(getBody.id).toBe("scan-e2e-001");
    expect(getBody.status).toBe("completed");
  });

  it("POST /api/v1/scan rejects invalid URL before touching DB or queue", async () => {
    const res = await app.request("/api/v1/scan", {
      method: "POST",
      body: JSON.stringify({ repoUrl: "ftp://bad-url" }),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(400);
    expect(vi.mocked(db.insert)).not.toHaveBeenCalled();
    expect(vi.mocked(enqueueScan)).not.toHaveBeenCalled();
  });

  it("GET /api/v1/scan/:id returns 404 for non-existent scan", async () => {
    const selectFromWhereMock = vi.fn().mockResolvedValue([]);
    const selectFromMock = vi.fn().mockReturnValue({ where: selectFromWhereMock });
    const selectMock = vi.fn().mockReturnValue({ from: selectFromMock });
    vi.mocked(db.select).mockImplementation(selectMock as any);

    const res = await app.request("/api/v1/scan/nonexistent-id");
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe("Scan not found");
  });

  it("POST /api/v1/scan with empty body returns 400", async () => {
    const res = await app.request("/api/v1/scan", {
      method: "POST",
      body: JSON.stringify({}),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("repoUrl is required");
  });

  it("POST /api/v1/scan accepts SSH URLs and enqueues", async () => {
    const mockScan = {
      id: "scan-e2e-002",
      repoUrl: "git@github.com:org/repo.git",
      status: "queued",
      createdAt: new Date(),
    };

    const returningMock = vi.fn().mockResolvedValue([mockScan]);
    const valuesMock = vi.fn().mockReturnValue({ returning: returningMock });
    vi.mocked(db.insert).mockReturnValue({ values: valuesMock } as any);
    vi.mocked(enqueueScan).mockResolvedValue(undefined);

    const res = await app.request("/api/v1/scan", {
      method: "POST",
      body: JSON.stringify({ repoUrl: "git@github.com:org/repo.git" }),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.id).toBe("scan-e2e-002");
    expect(vi.mocked(enqueueScan)).toHaveBeenCalledWith(
      "scan-e2e-002",
      "git@github.com:org/repo.git",
    );
  });
});
