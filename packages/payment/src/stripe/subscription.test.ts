import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("./client.js", () => ({
  getStripeClient: vi.fn(),
}));

vi.mock("@clawsec/shared", () => ({
  PLANS: {
    free: { tier: "free", stripePriceId: null, limits: {} },
    pro: { tier: "pro", stripePriceId: "price_pro_monthly", limits: {} },
    enterprise: { tier: "enterprise", stripePriceId: "price_enterprise_monthly", limits: {} },
  },
}));

const { getStripeClient } = await import("./client.js");
const {
  createStripeCustomer,
  createSubscriptionCheckout,
  cancelSubscription,
  reactivateSubscription,
  changeSubscriptionTier,
} = await import("./subscription.js");

describe("stripe subscription", () => {
  const mockCustomersCreate = vi.fn();
  const mockSessionsCreate = vi.fn();
  const mockSubscriptionsUpdate = vi.fn();
  const mockSubscriptionsRetrieve = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getStripeClient).mockReturnValue({
      customers: { create: mockCustomersCreate },
      checkout: { sessions: { create: mockSessionsCreate } },
      subscriptions: {
        update: mockSubscriptionsUpdate,
        retrieve: mockSubscriptionsRetrieve,
      },
    } as never);
  });

  describe("createStripeCustomer", () => {
    it("creates a Stripe customer with email and userId metadata", async () => {
      mockCustomersCreate.mockResolvedValue({ id: "cus_test_123" });

      const customer = await createStripeCustomer("test@example.com", "user-001");

      expect(customer.id).toBe("cus_test_123");
      expect(mockCustomersCreate).toHaveBeenCalledWith({
        email: "test@example.com",
        metadata: { userId: "user-001" },
      });
    });

    it("propagates Stripe SDK errors", async () => {
      mockCustomersCreate.mockRejectedValue(new Error("Rate limited"));

      await expect(
        createStripeCustomer("test@example.com", "user-001"),
      ).rejects.toThrow("Rate limited");
    });
  });

  describe("createSubscriptionCheckout", () => {
    it("creates a subscription checkout session for pro tier", async () => {
      mockSessionsCreate.mockResolvedValue({
        url: "https://checkout.stripe.com/sub_123",
      });

      const url = await createSubscriptionCheckout(
        "cus_test_123",
        "pro",
        "https://example.com/success",
        "https://example.com/cancel",
      );

      expect(url).toBe("https://checkout.stripe.com/sub_123");
      expect(mockSessionsCreate).toHaveBeenCalledWith({
        mode: "subscription",
        customer: "cus_test_123",
        line_items: [{ price: "price_pro_monthly", quantity: 1 }],
        success_url: "https://example.com/success",
        cancel_url: "https://example.com/cancel",
        metadata: { tier: "pro" },
      });
    });

    it("throws for free tier (no stripe price)", async () => {
      await expect(
        createSubscriptionCheckout("cus_test", "free", "http://ok", "http://cancel"),
      ).rejects.toThrow("No Stripe price configured for tier: free");
    });

    it("creates session for enterprise tier", async () => {
      mockSessionsCreate.mockResolvedValue({ url: "https://checkout.stripe.com/ent" });

      await createSubscriptionCheckout("cus_test", "enterprise", "http://ok", "http://cancel");

      const args = mockSessionsCreate.mock.calls[0]![0];
      expect(args.line_items[0].price).toBe("price_enterprise_monthly");
      expect(args.metadata.tier).toBe("enterprise");
    });
  });

  describe("cancelSubscription", () => {
    it("sets cancel_at_period_end to true", async () => {
      mockSubscriptionsUpdate.mockResolvedValue({ id: "sub_123" });

      await cancelSubscription("sub_123");

      expect(mockSubscriptionsUpdate).toHaveBeenCalledWith("sub_123", {
        cancel_at_period_end: true,
      });
    });
  });

  describe("reactivateSubscription", () => {
    it("sets cancel_at_period_end to false", async () => {
      mockSubscriptionsUpdate.mockResolvedValue({ id: "sub_123" });

      await reactivateSubscription("sub_123");

      expect(mockSubscriptionsUpdate).toHaveBeenCalledWith("sub_123", {
        cancel_at_period_end: false,
      });
    });
  });

  describe("changeSubscriptionTier", () => {
    it("updates subscription item price to new tier", async () => {
      mockSubscriptionsRetrieve.mockResolvedValue({
        id: "sub_123",
        items: { data: [{ id: "si_item_1" }] },
      });
      mockSubscriptionsUpdate.mockResolvedValue({ id: "sub_123" });

      await changeSubscriptionTier("sub_123", "enterprise");

      expect(mockSubscriptionsUpdate).toHaveBeenCalledWith("sub_123", {
        items: [{ id: "si_item_1", price: "price_enterprise_monthly" }],
        metadata: { tier: "enterprise" },
      });
    });

    it("throws when subscription has no items", async () => {
      mockSubscriptionsRetrieve.mockResolvedValue({
        id: "sub_123",
        items: { data: [] },
      });

      await expect(
        changeSubscriptionTier("sub_123", "pro"),
      ).rejects.toThrow("Subscription has no items");
    });

    it("throws for free tier (no stripe price)", async () => {
      await expect(
        changeSubscriptionTier("sub_123", "free"),
      ).rejects.toThrow("No Stripe price configured for tier: free");
    });
  });
});
