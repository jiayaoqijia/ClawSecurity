import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

vi.mock("../services/subscription-service.js", () => ({
  getSubscription: vi.fn(),
  getUsageSummary: vi.fn(),
  startSubscription: vi.fn(),
  cancelSubscription: vi.fn(),
  reactivateSubscription: vi.fn(),
  changeSubscriptionTier: vi.fn(),
}));

vi.mock("@clawsec/shared", () => ({
  PLANS: {
    free: {
      tier: "free", name: "Free", priceMonthlyUsd: 0,
      features: ["Unlimited scans"], limits: { scansPerMonth: -1, fixesPerMonth: 0, priorityQueue: false, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
    },
    pro: {
      tier: "pro", name: "Pro", priceMonthlyUsd: 1900, comingSoon: true,
      features: ["5 fixes/month"], limits: { scansPerMonth: -1, fixesPerMonth: 5, priorityQueue: true, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
    },
    enterprise: {
      tier: "enterprise", name: "Enterprise", priceMonthlyUsd: 9900, comingSoon: true,
      features: ["Unlimited fixes"], limits: { scansPerMonth: -1, fixesPerMonth: -1, priorityQueue: true, teamMembers: -1, apiAccess: true, dedicatedSupport: true },
    },
  },
}));

vi.mock("@clawsec/payment", () => ({
  SUBSCRIPTION_ADDRESS: "0x0000000000000000000000000000000000000000",
  SUBSCRIPTION_PRICES_USDC: {
    free: 0n,
    pro: 19_000_000n,
    enterprise: 99_000_000n,
  },
}));

const {
  getSubscription,
  getUsageSummary,
  cancelSubscription,
  reactivateSubscription,
  changeSubscriptionTier,
} = await import("../services/subscription-service.js");
const { subscription, plans } = await import("./subscription.js");

function buildApp() {
  const app = new Hono();
  // Inject user into context
  app.use("*", async (c, next) => {
    const userId = c.req.header("x-user-id");
    if (userId) {
      c.set("user", { id: userId, email: "test@example.com", name: "Test", role: "user", createdAt: "" });
    } else {
      c.set("user", null);
    }
    return next();
  });
  app.route("/api/v1/subscription", subscription);
  app.route("/api/v1/plans", plans);
  return app;
}

describe("subscription routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/v1/subscription", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/subscription");
      expect(res.status).toBe(401);
    });

    it("returns subscription and usage", async () => {
      vi.mocked(getSubscription).mockResolvedValue({
        id: "sub-001", userId: "user-001", tier: "pro", status: "active",
        paymentMethod: "stripe", stripeSubscriptionId: "sub_123", stripeCustomerId: "cus_123",
        cryptoWalletAddress: null, currentPeriodStart: "2026-01-01", currentPeriodEnd: "2026-02-01",
        cancelAtPeriodEnd: false, fixesUsedThisMonth: 2, usageResetAt: "2026-02-01",
        createdAt: "2026-01-01", updatedAt: "2026-01-01",
      });
      vi.mocked(getUsageSummary).mockResolvedValue({
        fixesUsedThisMonth: 2, fixesRemaining: 3, scansThisMonth: 0, periodEnd: "2026-02-01",
      });

      const res = await app.request("/api/v1/subscription", {
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.subscription.tier).toBe("pro");
      expect(body.usage.fixesRemaining).toBe(3);
    });
  });

  describe("POST /api/v1/subscription/checkout", () => {
    it("returns 401 when no user", async () => {
      const res = await app.request("/api/v1/subscription/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier: "pro" }),
      });
      expect(res.status).toBe(401);
    });

    it("returns 400 for invalid tier", async () => {
      const res = await app.request("/api/v1/subscription/checkout", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ tier: "free" }),
      });
      expect(res.status).toBe(400);
    });

    it("returns 400 for missing tier", async () => {
      const res = await app.request("/api/v1/subscription/checkout", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      expect(res.status).toBe(400);
    });

    it("returns 400 for coming-soon tier", async () => {
      const res = await app.request("/api/v1/subscription/checkout", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ tier: "pro" }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("coming soon");
    });
  });

  describe("POST /api/v1/subscription/crypto", () => {
    it("returns 400 for coming-soon tier", async () => {
      const res = await app.request("/api/v1/subscription/crypto", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ tier: "pro" }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("coming soon");
    });

    it("returns 400 for invalid tier", async () => {
      const res = await app.request("/api/v1/subscription/crypto", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ tier: "free" }),
      });
      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/v1/subscription/cancel", () => {
    it("cancels subscription", async () => {
      vi.mocked(cancelSubscription).mockResolvedValue(undefined);

      const res = await app.request("/api/v1/subscription/cancel", {
        method: "POST",
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
    });

    it("returns 400 on cancel error", async () => {
      vi.mocked(cancelSubscription).mockRejectedValue(
        new Error("Cannot cancel free subscription"),
      );

      const res = await app.request("/api/v1/subscription/cancel", {
        method: "POST",
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Cannot cancel free subscription");
    });
  });

  describe("POST /api/v1/subscription/reactivate", () => {
    it("reactivates subscription", async () => {
      vi.mocked(reactivateSubscription).mockResolvedValue(undefined);

      const res = await app.request("/api/v1/subscription/reactivate", {
        method: "POST",
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
    });

    it("returns 400 on reactivation error", async () => {
      vi.mocked(reactivateSubscription).mockRejectedValue(
        new Error("Subscription is not pending cancellation"),
      );

      const res = await app.request("/api/v1/subscription/reactivate", {
        method: "POST",
        headers: { "x-user-id": "user-001" },
      });
      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/v1/subscription/change", () => {
    it("returns 400 for coming-soon tier", async () => {
      const res = await app.request("/api/v1/subscription/change", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ tier: "enterprise" }),
      });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("coming soon");
    });

    it("changes subscription to free tier", async () => {
      vi.mocked(changeSubscriptionTier).mockResolvedValue(undefined);

      const res = await app.request("/api/v1/subscription/change", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ tier: "free" }),
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
    });

    it("returns 400 for invalid tier", async () => {
      const res = await app.request("/api/v1/subscription/change", {
        method: "POST",
        headers: { "x-user-id": "user-001", "Content-Type": "application/json" },
        body: JSON.stringify({ tier: "ultra" }),
      });
      expect(res.status).toBe(400);
    });
  });

  describe("GET /api/v1/plans", () => {
    it("returns all plan definitions (public, no auth)", async () => {
      const res = await app.request("/api/v1/plans");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(3);
      expect(body[0].tier).toBe("free");
      expect(body[1].tier).toBe("pro");
      expect(body[2].tier).toBe("enterprise");
      expect(body[1].priceMonthlyUsd).toBe(19);
      expect(body[0].comingSoon).toBe(false);
      expect(body[1].comingSoon).toBe(true);
      expect(body[2].comingSoon).toBe(true);
    });
  });
});
