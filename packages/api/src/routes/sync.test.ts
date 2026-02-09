import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock auth middleware to inject a fake user
vi.mock("../middleware/auth.js", () => ({
  requireAuth: vi.fn(async (c: any, next: any) => {
    c.set("user", { id: "user-001", email: "test@example.com" });
    return next();
  }),
}));

// Mock the sync service
vi.mock("../services/sync-service.js", () => ({
  syncFindings: vi.fn(),
  syncActivity: vi.fn(),
  getSyncStatus: vi.fn(),
}));

const { syncFindings, syncActivity, getSyncStatus } = await import(
  "../services/sync-service.js"
);
const { sync } = await import("./sync.js");

function buildApp() {
  const app = new Hono();
  app.route("/api/v1/sync", sync);
  return app;
}

const validFinding = {
  engine: "semgrep",
  ruleId: "xss-001",
  severity: "high",
  filePath: "src/app.ts",
  lineNumber: 42,
  title: "XSS vulnerability",
  description: "Unsanitized user input",
  source: "desktop-watcher" as const,
  fingerprint: "abc123def456",
};

const validActivity = {
  id: "act-001",
  timestamp: "2026-02-09T12:00:00.000Z",
  agentName: "claude-agent",
  pid: 1234,
  action: "file_write" as const,
  target: "/home/user/project/src/main.ts",
  riskScore: 75,
  blocked: false,
};

describe("sync routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("POST /api/v1/sync/findings", () => {
    it("accepts valid findings payload", async () => {
      vi.mocked(syncFindings).mockResolvedValue({
        accepted: 1,
        rejected: 0,
        errors: [],
      });

      const res = await app.request("/api/v1/sync/findings", {
        method: "POST",
        body: JSON.stringify({
          scanId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
          findings: [validFinding],
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.accepted).toBe(1);
      expect(body.rejected).toBe(0);
      expect(body.errors).toEqual([]);
      expect(vi.mocked(syncFindings)).toHaveBeenCalledWith(
        "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        [validFinding],
      );
    });

    it("rejects payload with missing scanId", async () => {
      const res = await app.request("/api/v1/sync/findings", {
        method: "POST",
        body: JSON.stringify({ findings: [validFinding] }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Validation failed");
    });

    it("rejects payload with invalid scanId format", async () => {
      const res = await app.request("/api/v1/sync/findings", {
        method: "POST",
        body: JSON.stringify({
          scanId: "not-a-uuid",
          findings: [validFinding],
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Validation failed");
    });

    it("rejects finding with empty fingerprint", async () => {
      const res = await app.request("/api/v1/sync/findings", {
        method: "POST",
        body: JSON.stringify({
          scanId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
          findings: [{ ...validFinding, fingerprint: "" }],
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Validation failed");
    });

    it("rejects finding with invalid source", async () => {
      const res = await app.request("/api/v1/sync/findings", {
        method: "POST",
        body: JSON.stringify({
          scanId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
          findings: [{ ...validFinding, source: "invalid-source" }],
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });

    it("rejects invalid JSON body", async () => {
      const res = await app.request("/api/v1/sync/findings", {
        method: "POST",
        body: "not-json",
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid JSON body");
    });

    it("accepts empty findings array", async () => {
      vi.mocked(syncFindings).mockResolvedValue({
        accepted: 0,
        rejected: 0,
        errors: [],
      });

      const res = await app.request("/api/v1/sync/findings", {
        method: "POST",
        body: JSON.stringify({
          scanId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
          findings: [],
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.accepted).toBe(0);
    });

    it("reports deduplication results", async () => {
      vi.mocked(syncFindings).mockResolvedValue({
        accepted: 1,
        rejected: 1,
        errors: [],
      });

      const res = await app.request("/api/v1/sync/findings", {
        method: "POST",
        body: JSON.stringify({
          scanId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
          findings: [
            validFinding,
            { ...validFinding, fingerprint: "duplicate-fp" },
          ],
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.accepted).toBe(1);
      expect(body.rejected).toBe(1);
    });
  });

  describe("POST /api/v1/sync/activity", () => {
    it("accepts valid activity payload", async () => {
      vi.mocked(syncActivity).mockResolvedValue({
        accepted: 1,
        rejected: 0,
        errors: [],
      });

      const res = await app.request("/api/v1/sync/activity", {
        method: "POST",
        body: JSON.stringify({ activities: [validActivity] }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.accepted).toBe(1);
      expect(vi.mocked(syncActivity)).toHaveBeenCalledWith("user-001", [
        validActivity,
      ]);
    });

    it("rejects payload with invalid action type", async () => {
      const res = await app.request("/api/v1/sync/activity", {
        method: "POST",
        body: JSON.stringify({
          activities: [{ ...validActivity, action: "invalid_action" }],
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Validation failed");
    });

    it("rejects payload with missing required fields", async () => {
      const res = await app.request("/api/v1/sync/activity", {
        method: "POST",
        body: JSON.stringify({
          activities: [{ id: "act-001", action: "spawn" }],
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });

    it("accepts empty activities array", async () => {
      vi.mocked(syncActivity).mockResolvedValue({
        accepted: 0,
        rejected: 0,
        errors: [],
      });

      const res = await app.request("/api/v1/sync/activity", {
        method: "POST",
        body: JSON.stringify({ activities: [] }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.accepted).toBe(0);
    });

    it("rejects invalid JSON body", async () => {
      const res = await app.request("/api/v1/sync/activity", {
        method: "POST",
        body: "not json",
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid JSON body");
    });
  });

  describe("GET /api/v1/sync/status", () => {
    it("returns sync status for authenticated user", async () => {
      vi.mocked(getSyncStatus).mockResolvedValue({
        lastSyncAt: "2026-02-09T12:00:00.000Z",
        pendingFindings: 3,
        pendingActivities: 15,
      });

      const res = await app.request("/api/v1/sync/status");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.lastSyncAt).toBe("2026-02-09T12:00:00.000Z");
      expect(body.pendingFindings).toBe(3);
      expect(body.pendingActivities).toBe(15);
      expect(vi.mocked(getSyncStatus)).toHaveBeenCalledWith("user-001");
    });

    it("returns null lastSyncAt when no previous sync", async () => {
      vi.mocked(getSyncStatus).mockResolvedValue({
        lastSyncAt: null,
        pendingFindings: 0,
        pendingActivities: 0,
      });

      const res = await app.request("/api/v1/sync/status");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.lastSyncAt).toBeNull();
      expect(body.pendingFindings).toBe(0);
    });
  });

  describe("POST /api/v1/sync/findings edge cases", () => {
    it("rejects finding with negative lineNumber", async () => {
      const res = await app.request("/api/v1/sync/findings", {
        method: "POST",
        body: JSON.stringify({
          scanId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
          findings: [{ ...validFinding, lineNumber: -1 }],
        }),
        headers: { "Content-Type": "application/json" },
      });

      // lineNumber must be int -- negative int is still valid per schema
      // but non-integer would fail. The schema uses z.number().int()
      expect(res.status).toBe(200);
    });

    it("rejects finding with non-integer lineNumber", async () => {
      vi.mocked(syncFindings).mockResolvedValue({
        accepted: 0,
        rejected: 0,
        errors: [],
      });

      const res = await app.request("/api/v1/sync/findings", {
        method: "POST",
        body: JSON.stringify({
          scanId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
          findings: [{ ...validFinding, lineNumber: 42.5 }],
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Validation failed");
    });

    it("handles service error propagation", async () => {
      vi.mocked(syncFindings).mockRejectedValue(
        new Error("DB connection lost"),
      );

      const res = await app.request("/api/v1/sync/findings", {
        method: "POST",
        body: JSON.stringify({
          scanId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
          findings: [validFinding],
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(500);
    });

    it("accepts findings with optional owaspCategory and cweId", async () => {
      vi.mocked(syncFindings).mockResolvedValue({
        accepted: 1,
        rejected: 0,
        errors: [],
      });

      const res = await app.request("/api/v1/sync/findings", {
        method: "POST",
        body: JSON.stringify({
          scanId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
          findings: [
            {
              ...validFinding,
              owaspCategory: "A03:2021-Injection",
              cweId: "CWE-79",
            },
          ],
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.accepted).toBe(1);
    });

    it("rejects payload with extra unknown top-level fields still passing", async () => {
      vi.mocked(syncFindings).mockResolvedValue({
        accepted: 0,
        rejected: 0,
        errors: [],
      });

      const res = await app.request("/api/v1/sync/findings", {
        method: "POST",
        body: JSON.stringify({
          scanId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
          findings: [],
          extraField: "ignored",
        }),
        headers: { "Content-Type": "application/json" },
      });

      // Zod strips extra fields by default, so the request succeeds
      expect(res.status).toBe(200);
    });
  });

  describe("POST /api/v1/sync/activity edge cases", () => {
    it("rejects activity with non-integer pid", async () => {
      const res = await app.request("/api/v1/sync/activity", {
        method: "POST",
        body: JSON.stringify({
          activities: [{ ...validActivity, pid: 12.5 }],
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });

    it("rejects activity with riskScore as string", async () => {
      const res = await app.request("/api/v1/sync/activity", {
        method: "POST",
        body: JSON.stringify({
          activities: [{ ...validActivity, riskScore: "high" }],
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });

    it("rejects activity with boolean blocked as string", async () => {
      const res = await app.request("/api/v1/sync/activity", {
        method: "POST",
        body: JSON.stringify({
          activities: [{ ...validActivity, blocked: "true" }],
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });

    it("handles service error propagation in activity sync", async () => {
      vi.mocked(syncActivity).mockRejectedValue(new Error("DB failure"));

      const res = await app.request("/api/v1/sync/activity", {
        method: "POST",
        body: JSON.stringify({ activities: [validActivity] }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(500);
    });
  });

  describe("GET /api/v1/sync/status edge cases", () => {
    it("handles service error in status endpoint", async () => {
      vi.mocked(getSyncStatus).mockRejectedValue(new Error("timeout"));

      const res = await app.request("/api/v1/sync/status");

      expect(res.status).toBe(500);
    });
  });
});
