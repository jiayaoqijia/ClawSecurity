import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

vi.mock("../services/advisory-service.js", () => ({
  getAdvisories: vi.fn(),
  getAdvisory: vi.fn(),
  getAdvisoryFeed: vi.fn(),
  pollNvdAdvisories: vi.fn(),
}));

const {
  getAdvisories,
  getAdvisory,
  getAdvisoryFeed,
  pollNvdAdvisories,
} = await import("../services/advisory-service.js");
const { advisoryRoutes } = await import("./advisory.js");

function buildApp() {
  const app = new Hono();
  app.use("*", async (c, next) => {
    const userId = c.req.header("x-user-id");
    if (userId) {
      c.set("user", { id: userId, email: "test@example.com", name: "Test", role: "user", createdAt: "" });
    } else {
      c.set("user", null);
    }
    return next();
  });
  app.route("/api/v1/advisories", advisoryRoutes);
  return app;
}

const mockAdvisory = {
  id: "CVE-2026-12345",
  severity: "high" as const,
  type: "cve" as const,
  title: "CVE-2026-12345: Test vulnerability",
  description: "A test vulnerability",
  cvssScore: 88,
  nvdUrl: "https://nvd.nist.gov/vuln/detail/CVE-2026-12345",
  affectedSkills: ["code-review"],
  action: "Patch immediately",
  source: "nvd" as const,
  createdAt: "2026-01-15T00:00:00.000Z",
  updatedAt: "2026-01-15T00:00:00.000Z",
};

const mockFeedEntry = {
  id: "CVE-2026-12345",
  severity: "high" as const,
  type: "cve" as const,
  title: "CVE-2026-12345: Test vulnerability",
  cvss_score: 88,
  nvd_url: "https://nvd.nist.gov/vuln/detail/CVE-2026-12345",
  action: "Patch immediately",
};

describe("advisory routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/v1/advisories", () => {
    it("returns advisories list", async () => {
      vi.mocked(getAdvisories).mockResolvedValue({
        advisories: [mockAdvisory],
        total: 1,
      });

      const res = await app.request("/api/v1/advisories");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.advisories).toHaveLength(1);
      expect(body.total).toBe(1);
    });

    it("returns empty list when no advisories", async () => {
      vi.mocked(getAdvisories).mockResolvedValue({
        advisories: [],
        total: 0,
      });

      const res = await app.request("/api/v1/advisories");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.advisories).toHaveLength(0);
    });

    it("passes severity filter", async () => {
      vi.mocked(getAdvisories).mockResolvedValue({ advisories: [], total: 0 });

      await app.request("/api/v1/advisories?severity=critical");

      expect(getAdvisories).toHaveBeenCalledWith({
        severity: "critical",
        type: undefined,
        limit: undefined,
        offset: undefined,
      });
    });

    it("passes type filter", async () => {
      vi.mocked(getAdvisories).mockResolvedValue({ advisories: [], total: 0 });

      await app.request("/api/v1/advisories?type=prompt_injection");

      expect(getAdvisories).toHaveBeenCalledWith({
        severity: undefined,
        type: "prompt_injection",
        limit: undefined,
        offset: undefined,
      });
    });

    it("passes limit and offset", async () => {
      vi.mocked(getAdvisories).mockResolvedValue({ advisories: [], total: 0 });

      await app.request("/api/v1/advisories?limit=10&offset=20");

      expect(getAdvisories).toHaveBeenCalledWith({
        severity: undefined,
        type: undefined,
        limit: 10,
        offset: 20,
      });
    });

    it("passes all filters combined", async () => {
      vi.mocked(getAdvisories).mockResolvedValue({ advisories: [], total: 0 });

      await app.request("/api/v1/advisories?severity=high&type=cve&limit=5&offset=0");

      expect(getAdvisories).toHaveBeenCalledWith({
        severity: "high",
        type: "cve",
        limit: 5,
        offset: 0,
      });
    });

    it("does not require auth for listing", async () => {
      vi.mocked(getAdvisories).mockResolvedValue({ advisories: [mockAdvisory], total: 1 });

      const res = await app.request("/api/v1/advisories");
      expect(res.status).toBe(200);
    });
  });

  describe("GET /api/v1/advisories/feed.json", () => {
    it("returns feed in public format", async () => {
      vi.mocked(getAdvisoryFeed).mockResolvedValue([mockFeedEntry]);

      const res = await app.request("/api/v1/advisories/feed.json");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.feed_version).toBe("1.0");
      expect(body.generator).toBe("ClawSecurity Advisory Feed");
      expect(body.updated_at).toBeDefined();
      expect(body.entries).toHaveLength(1);
      expect(body.entries[0].id).toBe("CVE-2026-12345");
    });

    it("returns empty entries when no advisories", async () => {
      vi.mocked(getAdvisoryFeed).mockResolvedValue([]);

      const res = await app.request("/api/v1/advisories/feed.json");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.entries).toHaveLength(0);
    });

    it("does not require auth for feed", async () => {
      vi.mocked(getAdvisoryFeed).mockResolvedValue([]);

      const res = await app.request("/api/v1/advisories/feed.json");
      expect(res.status).toBe(200);
    });
  });

  describe("POST /api/v1/advisories/poll", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/advisories/poll", {
        method: "POST",
      });
      expect(res.status).toBe(401);
    });

    it("triggers NVD poll and returns created advisories", async () => {
      vi.mocked(pollNvdAdvisories).mockResolvedValue([mockAdvisory]);

      const res = await app.request("/api/v1/advisories/poll", {
        method: "POST",
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.created).toBe(1);
      expect(body.advisories).toHaveLength(1);
    });

    it("returns zero created when no new advisories", async () => {
      vi.mocked(pollNvdAdvisories).mockResolvedValue([]);

      const res = await app.request("/api/v1/advisories/poll", {
        method: "POST",
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.created).toBe(0);
      expect(body.advisories).toHaveLength(0);
    });
  });

  describe("GET /api/v1/advisories/:id", () => {
    it("returns a single advisory", async () => {
      vi.mocked(getAdvisory).mockResolvedValue(mockAdvisory);

      const res = await app.request("/api/v1/advisories/CVE-2026-12345");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.id).toBe("CVE-2026-12345");
      expect(body.severity).toBe("high");
      expect(body.type).toBe("cve");
    });

    it("returns 404 when advisory not found", async () => {
      vi.mocked(getAdvisory).mockResolvedValue(null);

      const res = await app.request("/api/v1/advisories/CVE-nonexistent");
      expect(res.status).toBe(404);
    });

    it("does not require auth for single advisory", async () => {
      vi.mocked(getAdvisory).mockResolvedValue(mockAdvisory);

      const res = await app.request("/api/v1/advisories/CVE-2026-12345");
      expect(res.status).toBe(200);
    });
  });
});
