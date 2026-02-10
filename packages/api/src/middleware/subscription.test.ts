import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

vi.mock("../services/subscription-service.js", () => ({
  getSubscriptionSummary: vi.fn(),
  getUsageSummary: vi.fn(),
  canAccessFixes: vi.fn(),
  canAccessApi: vi.fn(),
}));

const {
  getSubscriptionSummary,
  getUsageSummary,
  canAccessFixes,
  canAccessApi,
} = await import("../services/subscription-service.js");
const { requireSubscription, requireEnterprise } = await import(
  "./subscription.js"
);

function buildApp(middleware: (c: never, next: never) => Promise<unknown>) {
  const app = new Hono();
  // Simulate setting user in context
  app.use("*", async (c, next) => {
    const userId = c.req.header("x-user-id");
    if (userId) {
      c.set("user", { id: userId, email: "test@example.com", name: "Test", role: "user", createdAt: "" });
    } else {
      c.set("user", null);
    }
    return next();
  });
  app.use("*", middleware as never);
  app.get("/test", (c) => c.json({ ok: true }));
  return app;
}

describe("subscription middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("requireSubscription", () => {
    const app = buildApp(requireSubscription);

    it("returns 401 when no user is authenticated", async () => {
      const res = await app.request("/test");
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBe("Authentication required");
    });

    it("returns 403 when user has free tier (no fix access)", async () => {
      vi.mocked(getSubscriptionSummary).mockResolvedValue({
        tier: "free",
        status: "active",
        currentPeriodEnd: "",
        cancelAtPeriodEnd: false,
        limits: { scansPerMonth: -1, fixesPerMonth: 0, priorityQueue: false, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
      });
      vi.mocked(getUsageSummary).mockResolvedValue({
        fixesUsedThisMonth: 0,
        fixesRemaining: 0,
        scansThisMonth: 0,
        periodEnd: "",
      });
      vi.mocked(canAccessFixes).mockReturnValue(false);

      const res = await app.request("/test", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.error).toBe("Subscription required");
      expect(body.upgradeUrl).toBe("/pricing");
    });

    it("allows request when user has active subscription with fix access", async () => {
      vi.mocked(getSubscriptionSummary).mockResolvedValue({
        tier: "pro",
        status: "active",
        currentPeriodEnd: "2026-02-01T00:00:00.000Z",
        cancelAtPeriodEnd: false,
        limits: { scansPerMonth: -1, fixesPerMonth: 5, priorityQueue: true, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
      });
      vi.mocked(getUsageSummary).mockResolvedValue({
        fixesUsedThisMonth: 2,
        fixesRemaining: 3,
        scansThisMonth: 0,
        periodEnd: "2026-02-01T00:00:00.000Z",
      });
      vi.mocked(canAccessFixes).mockReturnValue(true);

      const res = await app.request("/test", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
    });

    it("returns 403 when pro user has exhausted fixes", async () => {
      vi.mocked(getSubscriptionSummary).mockResolvedValue({
        tier: "pro",
        status: "active",
        currentPeriodEnd: "2026-02-01T00:00:00.000Z",
        cancelAtPeriodEnd: false,
        limits: { scansPerMonth: -1, fixesPerMonth: 5, priorityQueue: true, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
      });
      vi.mocked(getUsageSummary).mockResolvedValue({
        fixesUsedThisMonth: 5,
        fixesRemaining: 0,
        scansThisMonth: 0,
        periodEnd: "2026-02-01T00:00:00.000Z",
      });
      vi.mocked(canAccessFixes).mockReturnValue(false);

      const res = await app.request("/test", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(403);
    });

    it("allows enterprise users", async () => {
      vi.mocked(getSubscriptionSummary).mockResolvedValue({
        tier: "enterprise",
        status: "active",
        currentPeriodEnd: "2026-02-01T00:00:00.000Z",
        cancelAtPeriodEnd: false,
        limits: { scansPerMonth: -1, fixesPerMonth: -1, priorityQueue: true, teamMembers: -1, apiAccess: true, dedicatedSupport: true },
      });
      vi.mocked(getUsageSummary).mockResolvedValue({
        fixesUsedThisMonth: 50,
        fixesRemaining: -1,
        scansThisMonth: 0,
        periodEnd: "2026-02-01T00:00:00.000Z",
      });
      vi.mocked(canAccessFixes).mockReturnValue(true);

      const res = await app.request("/test", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
    });
  });

  describe("requireEnterprise", () => {
    const app = buildApp(requireEnterprise);

    it("returns 401 when no user is authenticated", async () => {
      const res = await app.request("/test");
      expect(res.status).toBe(401);
    });

    it("returns 403 for free tier user", async () => {
      vi.mocked(getSubscriptionSummary).mockResolvedValue({
        tier: "free",
        status: "active",
        currentPeriodEnd: "",
        cancelAtPeriodEnd: false,
        limits: { scansPerMonth: -1, fixesPerMonth: 0, priorityQueue: false, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
      });
      vi.mocked(canAccessApi).mockReturnValue(false);

      const res = await app.request("/test", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.error).toBe("Enterprise subscription required");
    });

    it("returns 403 for pro tier user", async () => {
      vi.mocked(getSubscriptionSummary).mockResolvedValue({
        tier: "pro",
        status: "active",
        currentPeriodEnd: "",
        cancelAtPeriodEnd: false,
        limits: { scansPerMonth: -1, fixesPerMonth: 5, priorityQueue: true, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
      });
      vi.mocked(canAccessApi).mockReturnValue(false);

      const res = await app.request("/test", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(403);
    });

    it("allows enterprise tier user", async () => {
      vi.mocked(getSubscriptionSummary).mockResolvedValue({
        tier: "enterprise",
        status: "active",
        currentPeriodEnd: "",
        cancelAtPeriodEnd: false,
        limits: { scansPerMonth: -1, fixesPerMonth: -1, priorityQueue: true, teamMembers: -1, apiAccess: true, dedicatedSupport: true },
      });
      vi.mocked(canAccessApi).mockReturnValue(true);

      const res = await app.request("/test", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ok).toBe(true);
    });
  });
});
