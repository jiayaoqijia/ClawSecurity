import { describe, it, expect, vi } from "vitest";
import { Hono } from "hono";

// Mock the db module before importing the health route
vi.mock("../db/index.js", () => ({
  db: {
    execute: vi.fn().mockResolvedValue([{ "?column?": 1 }]),
  },
}));

// Mock audit service (fire-and-forget, no-op in tests)
vi.mock("../services/audit-service.js", () => ({
  logAuditAction: vi.fn(),
}));

const { health } = await import("./health.js");

const app = new Hono();
app.route("/health", health);

describe("health routes", () => {
  it("GET /health returns ok", async () => {
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.timestamp).toBeDefined();
  });

  it("GET /health/ready returns ready when DB is available", async () => {
    const res = await app.request("/health/ready");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ready");
  });

  it("GET /health/ready returns 503 when DB is down", async () => {
    const { db } = await import("../db/index.js");
    vi.mocked(db.execute).mockRejectedValueOnce(new Error("connection refused"));

    const res = await app.request("/health/ready");
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.status).toBe("unavailable");
  });
});

describe("scan routes", () => {
  it("POST /api/v1/scan creates a scan", async () => {
    // Mock the scan service
    vi.mock("../services/scan-service.js", () => ({
      createScan: vi.fn().mockResolvedValue({
        id: "test-scan-id",
        status: "queued",
        repoUrl: "https://github.com/test/repo",
      }),
      getScan: vi.fn().mockResolvedValue({
        id: "test-scan-id",
        repoUrl: "https://github.com/test/repo",
        status: "queued",
        findingsCount: 0,
        createdAt: "2026-01-01T00:00:00.000Z",
      }),
      getScanFindings: vi.fn().mockResolvedValue([]),
    }));

    const { scan } = await import("./scan.js");
    const scanApp = new Hono();
    scanApp.route("/api/v1/scan", scan);

    const res = await scanApp.request("/api/v1/scan", {
      method: "POST",
      body: JSON.stringify({ repoUrl: "https://github.com/test/repo" }),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.id).toBe("test-scan-id");
    expect(body.status).toBe("queued");
    expect(body.repoUrl).toBe("https://github.com/test/repo");
  });

  it("POST /api/v1/scan rejects missing repoUrl", async () => {
    const { scan } = await import("./scan.js");
    const scanApp = new Hono();
    scanApp.route("/api/v1/scan", scan);

    const res = await scanApp.request("/api/v1/scan", {
      method: "POST",
      body: JSON.stringify({}),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(400);
  });
});
