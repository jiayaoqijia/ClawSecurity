import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock DB
vi.mock("../db/index.js", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
  },
}));

// Mock DB schema
vi.mock("../db/schema.js", () => ({
  subscriptions: { userId: "user_id" },
  users: { id: "id", stripeCustomerId: "stripe_customer_id" },
}));

// Mock drizzle-orm
vi.mock("drizzle-orm", () => ({
  eq: vi.fn((_col: unknown, val: unknown) => ({ _type: "eq", val })),
}));

// Mock payment
vi.mock("@clawsec/payment", () => ({
  createSubscription: vi.fn(),
  cancelStripeSubscription: vi.fn(),
  reactivateStripeSubscription: vi.fn(),
  changeStripeSubscriptionTier: vi.fn(),
}));

// Mock shared
vi.mock("@clawsec/shared", () => ({
  PLANS: {
    free: { tier: "free", limits: { scansPerMonth: -1, fixesPerMonth: 0, priorityQueue: false, teamMembers: 0, apiAccess: false, dedicatedSupport: false } },
    pro: { tier: "pro", limits: { scansPerMonth: -1, fixesPerMonth: 5, priorityQueue: true, teamMembers: 0, apiAccess: false, dedicatedSupport: false } },
    enterprise: { tier: "enterprise", limits: { scansPerMonth: -1, fixesPerMonth: -1, priorityQueue: true, teamMembers: -1, apiAccess: true, dedicatedSupport: true } },
  },
  getPlanLimits: vi.fn((tier: string) => {
    const limits: Record<string, unknown> = {
      free: { scansPerMonth: -1, fixesPerMonth: 0, priorityQueue: false, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
      pro: { scansPerMonth: -1, fixesPerMonth: 5, priorityQueue: true, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
      enterprise: { scansPerMonth: -1, fixesPerMonth: -1, priorityQueue: true, teamMembers: -1, apiAccess: true, dedicatedSupport: true },
    };
    return limits[tier];
  }),
}));

const { db } = await import("../db/index.js");

const {
  getSubscription,
  getSubscriptionSummary,
  getUsageSummary,
  createFreeSubscription,
  cancelSubscription,
  reactivateSubscription,
  changeSubscriptionTier,
  canAccessFixes,
  hasPriorityQueue,
  canAccessApi,
  incrementFixUsage,
  resetMonthlyUsage,
} = await import("./subscription-service.js");

const mockSubRow = {
  id: "sub-001",
  userId: "user-001",
  tier: "pro",
  status: "active",
  paymentMethod: "stripe",
  stripeSubscriptionId: "sub_stripe_123",
  stripeCustomerId: "cus_stripe_123",
  cryptoWalletAddress: null,
  currentPeriodStart: new Date("2026-01-01"),
  currentPeriodEnd: new Date("2026-02-01"),
  cancelAtPeriodEnd: false,
  fixesUsedThisMonth: 2,
  usageResetAt: new Date("2026-02-01"),
  createdAt: new Date("2026-01-01"),
  updatedAt: new Date("2026-01-01"),
};

function mockSelectChain(result: unknown[]) {
  const chain = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockResolvedValue(result),
  };
  vi.mocked(db.select).mockReturnValue(chain as never);
  return chain;
}

function mockInsertChain(result: unknown[]) {
  const chain = {
    values: vi.fn().mockReturnThis(),
    returning: vi.fn().mockResolvedValue(result),
  };
  vi.mocked(db.insert).mockReturnValue(chain as never);
  return chain;
}

function mockUpdateChain() {
  const chain = {
    set: vi.fn().mockReturnThis(),
    where: vi.fn().mockResolvedValue(undefined),
  };
  vi.mocked(db.update).mockReturnValue(chain as never);
  return chain;
}

describe("subscription-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getSubscription", () => {
    it("returns a subscription for existing user", async () => {
      mockSelectChain([mockSubRow]);

      const sub = await getSubscription("user-001");

      expect(sub).not.toBeNull();
      expect(sub!.tier).toBe("pro");
      expect(sub!.status).toBe("active");
      expect(sub!.fixesUsedThisMonth).toBe(2);
    });

    it("returns null for user without subscription", async () => {
      mockSelectChain([]);

      const sub = await getSubscription("user-unknown");

      expect(sub).toBeNull();
    });
  });

  describe("getSubscriptionSummary", () => {
    it("returns summary with plan limits for subscribed user", async () => {
      mockSelectChain([mockSubRow]);

      const summary = await getSubscriptionSummary("user-001");

      expect(summary.tier).toBe("pro");
      expect(summary.status).toBe("active");
      expect(summary.limits.fixesPerMonth).toBe(5);
      expect(summary.limits.priorityQueue).toBe(true);
    });

    it("returns free tier summary for user without subscription", async () => {
      mockSelectChain([]);

      const summary = await getSubscriptionSummary("user-new");

      expect(summary.tier).toBe("free");
      expect(summary.status).toBe("active");
      expect(summary.limits.fixesPerMonth).toBe(0);
    });
  });

  describe("getUsageSummary", () => {
    it("returns usage with fixes remaining for pro user", async () => {
      mockSelectChain([mockSubRow]);

      const usage = await getUsageSummary("user-001");

      expect(usage.fixesUsedThisMonth).toBe(2);
      expect(usage.fixesRemaining).toBe(3); // 5 - 2
    });

    it("returns -1 remaining for enterprise (unlimited)", async () => {
      mockSelectChain([{ ...mockSubRow, tier: "enterprise" }]);

      const usage = await getUsageSummary("user-001");

      expect(usage.fixesRemaining).toBe(-1);
    });

    it("returns zero remaining for free tier", async () => {
      mockSelectChain([]);

      const usage = await getUsageSummary("user-new");

      expect(usage.fixesUsedThisMonth).toBe(0);
      expect(usage.fixesRemaining).toBe(0);
    });
  });

  describe("createFreeSubscription", () => {
    it("creates a free subscription record", async () => {
      mockInsertChain([mockSubRow]);

      const sub = await createFreeSubscription("user-001");

      expect(sub.tier).toBe("pro"); // returned mock, not actual value
      expect(vi.mocked(db.insert)).toHaveBeenCalled();
    });

    it("throws when insert fails", async () => {
      mockInsertChain([]);

      await expect(createFreeSubscription("user-fail")).rejects.toThrow(
        "Failed to create subscription",
      );
    });
  });

  describe("cancelSubscription", () => {
    it("cancels a paid subscription", async () => {
      mockSelectChain([mockSubRow]);
      mockUpdateChain();

      // cancelStripeSubscription is mocked
      await cancelSubscription("user-001");

      expect(vi.mocked(db.update)).toHaveBeenCalled();
    });

    it("throws for free subscription", async () => {
      mockSelectChain([{ ...mockSubRow, tier: "free" }]);

      await expect(cancelSubscription("user-001")).rejects.toThrow(
        "Cannot cancel free subscription",
      );
    });

    it("throws when no subscription exists", async () => {
      mockSelectChain([]);

      await expect(cancelSubscription("user-none")).rejects.toThrow(
        "No subscription found",
      );
    });
  });

  describe("reactivateSubscription", () => {
    it("reactivates a canceled subscription", async () => {
      mockSelectChain([{ ...mockSubRow, cancelAtPeriodEnd: true }]);
      mockUpdateChain();

      await reactivateSubscription("user-001");

      expect(vi.mocked(db.update)).toHaveBeenCalled();
    });

    it("throws when subscription is not pending cancellation", async () => {
      mockSelectChain([mockSubRow]); // cancelAtPeriodEnd: false

      await expect(reactivateSubscription("user-001")).rejects.toThrow(
        "Subscription is not pending cancellation",
      );
    });
  });

  describe("changeSubscriptionTier", () => {
    it("changes tier for a stripe subscription", async () => {
      mockSelectChain([mockSubRow]);
      mockUpdateChain();

      await changeSubscriptionTier("user-001", "enterprise");

      expect(vi.mocked(db.update)).toHaveBeenCalled();
    });

    it("downgrades to free by canceling", async () => {
      // First call for changeSubscriptionTier -> getSubscription
      // Second call for cancelSubscription -> getSubscription
      const selectMock = vi.fn();
      const fromMock = vi.fn().mockReturnValue({ where: selectMock });
      vi.mocked(db.select).mockReturnValue({ from: fromMock } as never);
      selectMock.mockResolvedValue([mockSubRow]);
      mockUpdateChain();

      await changeSubscriptionTier("user-001", "free");

      expect(vi.mocked(db.update)).toHaveBeenCalled();
    });
  });

  describe("canAccessFixes", () => {
    it("returns false for free tier (0 fixes)", () => {
      const result = canAccessFixes({
        tier: "free",
        status: "active",
        currentPeriodEnd: "",
        cancelAtPeriodEnd: false,
        limits: { scansPerMonth: -1, fixesPerMonth: 0, priorityQueue: false, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
        fixesUsedThisMonth: 0,
      });
      expect(result).toBe(false);
    });

    it("returns true for pro with remaining fixes", () => {
      const result = canAccessFixes({
        tier: "pro",
        status: "active",
        currentPeriodEnd: "",
        cancelAtPeriodEnd: false,
        limits: { scansPerMonth: -1, fixesPerMonth: 5, priorityQueue: true, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
        fixesUsedThisMonth: 3,
      });
      expect(result).toBe(true);
    });

    it("returns false for pro with exhausted fixes", () => {
      const result = canAccessFixes({
        tier: "pro",
        status: "active",
        currentPeriodEnd: "",
        cancelAtPeriodEnd: false,
        limits: { scansPerMonth: -1, fixesPerMonth: 5, priorityQueue: true, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
        fixesUsedThisMonth: 5,
      });
      expect(result).toBe(false);
    });

    it("returns true for enterprise (unlimited)", () => {
      const result = canAccessFixes({
        tier: "enterprise",
        status: "active",
        currentPeriodEnd: "",
        cancelAtPeriodEnd: false,
        limits: { scansPerMonth: -1, fixesPerMonth: -1, priorityQueue: true, teamMembers: -1, apiAccess: true, dedicatedSupport: true },
        fixesUsedThisMonth: 100,
      });
      expect(result).toBe(true);
    });
  });

  describe("hasPriorityQueue", () => {
    it("returns false for free", () => {
      expect(hasPriorityQueue({
        tier: "free", status: "active", currentPeriodEnd: "", cancelAtPeriodEnd: false,
        limits: { scansPerMonth: -1, fixesPerMonth: 0, priorityQueue: false, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
      })).toBe(false);
    });

    it("returns true for pro", () => {
      expect(hasPriorityQueue({
        tier: "pro", status: "active", currentPeriodEnd: "", cancelAtPeriodEnd: false,
        limits: { scansPerMonth: -1, fixesPerMonth: 5, priorityQueue: true, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
      })).toBe(true);
    });
  });

  describe("canAccessApi", () => {
    it("returns false for free", () => {
      expect(canAccessApi({
        tier: "free", status: "active", currentPeriodEnd: "", cancelAtPeriodEnd: false,
        limits: { scansPerMonth: -1, fixesPerMonth: 0, priorityQueue: false, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
      })).toBe(false);
    });

    it("returns false for pro", () => {
      expect(canAccessApi({
        tier: "pro", status: "active", currentPeriodEnd: "", cancelAtPeriodEnd: false,
        limits: { scansPerMonth: -1, fixesPerMonth: 5, priorityQueue: true, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
      })).toBe(false);
    });

    it("returns true for enterprise", () => {
      expect(canAccessApi({
        tier: "enterprise", status: "active", currentPeriodEnd: "", cancelAtPeriodEnd: false,
        limits: { scansPerMonth: -1, fixesPerMonth: -1, priorityQueue: true, teamMembers: -1, apiAccess: true, dedicatedSupport: true },
      })).toBe(true);
    });
  });

  describe("incrementFixUsage", () => {
    it("increments fixesUsedThisMonth", async () => {
      mockSelectChain([mockSubRow]);
      mockUpdateChain();

      await incrementFixUsage("user-001");

      expect(vi.mocked(db.update)).toHaveBeenCalled();
    });

    it("does nothing if no subscription exists", async () => {
      mockSelectChain([]);

      await incrementFixUsage("user-none");

      expect(vi.mocked(db.update)).not.toHaveBeenCalled();
    });
  });

  describe("resetMonthlyUsage", () => {
    it("resets fixesUsedThisMonth to 0", async () => {
      mockUpdateChain();

      await resetMonthlyUsage("user-001");

      expect(vi.mocked(db.update)).toHaveBeenCalled();
    });
  });
});
