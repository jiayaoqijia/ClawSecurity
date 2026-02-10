import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock the scan service
vi.mock("../services/scan-service.js", () => ({
  createScan: vi.fn(),
}));

describe("demo scan routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("POST /api/v1/demo/scan - validation", () => {
    // Use a single app for validation tests (order matters for rate limit count)
    let app: Hono;

    beforeEach(async () => {
      // Reset modules to get a fresh rate limiter for each test
      vi.resetModules();
      vi.mock("../services/scan-service.js", () => ({
        createScan: vi.fn(),
      }));
      const scanService = await import("../services/scan-service.js");
      const { demo } = await import("./demo.js");
      app = new Hono();
      app.route("/api/v1/demo", demo);
      // Re-assign createScan mock for assertions
      vi.mocked(scanService.createScan).mockResolvedValue({
        id: "demo-001",
        status: "queued",
        repoUrl: "https://github.com/test/repo",
      });
    });

    it("queues a demo scan with valid repoUrl", async () => {
      const res = await app.request("/api/v1/demo/scan", {
        method: "POST",
        body: JSON.stringify({ repoUrl: "https://github.com/test/repo" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.scanId).toBe("demo-001");
      expect(body.status).toBe("queued");
      expect(body.message).toContain("Demo scan queued");
    });

    it("accepts git@ SSH URLs", async () => {
      const scanService = await import("../services/scan-service.js");
      vi.mocked(scanService.createScan).mockResolvedValue({
        id: "demo-002",
        status: "queued",
        repoUrl: "git@github.com:test/repo.git",
      });

      const res = await app.request("/api/v1/demo/scan", {
        method: "POST",
        body: JSON.stringify({ repoUrl: "git@github.com:test/repo.git" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(201);
    });

    it("rejects missing repoUrl with 400", async () => {
      const res = await app.request("/api/v1/demo/scan", {
        method: "POST",
        body: JSON.stringify({}),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("repoUrl is required");
    });

    it("rejects non-string repoUrl with 400", async () => {
      const res = await app.request("/api/v1/demo/scan", {
        method: "POST",
        body: JSON.stringify({ repoUrl: 42 }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("repoUrl is required");
    });

    it("rejects invalid URL format with 400", async () => {
      const res = await app.request("/api/v1/demo/scan", {
        method: "POST",
        body: JSON.stringify({ repoUrl: "not-a-valid-url" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid repository URL");
    });

    it("rejects http:// URLs", async () => {
      const res = await app.request("/api/v1/demo/scan", {
        method: "POST",
        body: JSON.stringify({ repoUrl: "http://github.com/test/repo" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/v1/demo/scan - rate limiting", () => {
    it("rate limits after 3 requests per hour", async () => {
      vi.resetModules();
      vi.mock("../services/scan-service.js", () => ({
        createScan: vi.fn().mockResolvedValue({
          id: "demo-rl",
          status: "queued",
          repoUrl: "https://github.com/test/repo",
        }),
      }));
      const { demo } = await import("./demo.js");
      const app = new Hono();
      app.route("/api/v1/demo", demo);

      const makeRequest = () =>
        app.request("/api/v1/demo/scan", {
          method: "POST",
          body: JSON.stringify({ repoUrl: "https://github.com/test/repo" }),
          headers: { "Content-Type": "application/json" },
        });

      const res1 = await makeRequest();
      expect(res1.status).toBe(201);

      const res2 = await makeRequest();
      expect(res2.status).toBe(201);

      const res3 = await makeRequest();
      expect(res3.status).toBe(201);

      // 4th request should be rate limited
      const res4 = await makeRequest();
      expect(res4.status).toBe(429);
      const body = await res4.json();
      expect(body.error).toBe("Too Many Requests");
    });

    it("includes rate limit headers", async () => {
      vi.resetModules();
      vi.mock("../services/scan-service.js", () => ({
        createScan: vi.fn().mockResolvedValue({
          id: "demo-hdr",
          status: "queued",
          repoUrl: "https://github.com/test/repo",
        }),
      }));
      const { demo } = await import("./demo.js");
      const app = new Hono();
      app.route("/api/v1/demo", demo);

      const res = await app.request("/api/v1/demo/scan", {
        method: "POST",
        body: JSON.stringify({ repoUrl: "https://github.com/test/repo" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.headers.get("X-RateLimit-Limit")).toBe("3");
      expect(res.headers.get("X-RateLimit-Remaining")).toBe("2");
    });
  });
});
