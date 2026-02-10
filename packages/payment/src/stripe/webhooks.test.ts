import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the client module
vi.mock("./client.js", () => ({
  getStripeClient: vi.fn(),
}));

vi.mock("@clawsec/shared", () => ({
  getPlanByStripePriceId: vi.fn((priceId: string) => {
    if (priceId === "price_pro_monthly") return { tier: "pro" };
    if (priceId === "price_enterprise_monthly") return { tier: "enterprise" };
    return undefined;
  }),
}));

const { getStripeClient } = await import("./client.js");
const { handleWebhook } = await import("./webhooks.js");

describe("handleWebhook", () => {
  const mockConstructEvent = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    process.env["STRIPE_WEBHOOK_SECRET"] = "whsec_test_secret";

    vi.mocked(getStripeClient).mockReturnValue({
      webhooks: {
        constructEvent: mockConstructEvent,
      },
    } as never);
  });

  it("handles checkout.session.completed event with fixId (legacy payment)", () => {
    mockConstructEvent.mockReturnValue({
      type: "checkout.session.completed",
      data: {
        object: {
          metadata: { fixId: "fix-001" },
        },
      },
    });

    const result = handleWebhook("body", "sig_test");

    expect(result.event).toBe("checkout.session.completed");
    expect(result.type).toBe("payment");
    expect(result.fixId).toBe("fix-001");
  });

  it("handles checkout.session.completed for subscription checkout", () => {
    mockConstructEvent.mockReturnValue({
      type: "checkout.session.completed",
      data: {
        object: {
          subscription: "sub_123",
          customer: "cus_456",
          metadata: { tier: "pro" },
        },
      },
    });

    const result = handleWebhook("body", "sig_test");

    expect(result.event).toBe("checkout.session.completed");
    expect(result.type).toBe("subscription");
    expect(result.subscriptionId).toBe("sub_123");
    expect(result.customerId).toBe("cus_456");
    expect(result.tier).toBe("pro");
  });

  it("handles customer.subscription.created", () => {
    mockConstructEvent.mockReturnValue({
      type: "customer.subscription.created",
      data: {
        object: {
          id: "sub_new",
          customer: "cus_789",
          status: "active",
          current_period_end: 1700000000,
          items: { data: [{ price: { id: "price_pro_monthly" } }] },
        },
      },
    });

    const result = handleWebhook("body", "sig_test");

    expect(result.event).toBe("customer.subscription.created");
    expect(result.type).toBe("subscription");
    expect(result.subscriptionId).toBe("sub_new");
    expect(result.customerId).toBe("cus_789");
    expect(result.tier).toBe("pro");
    expect(result.status).toBe("active");
    expect(result.periodEnd).toBeDefined();
  });

  it("handles customer.subscription.updated", () => {
    mockConstructEvent.mockReturnValue({
      type: "customer.subscription.updated",
      data: {
        object: {
          id: "sub_upd",
          customer: "cus_789",
          status: "active",
          current_period_end: 1700000000,
          items: { data: [{ price: { id: "price_enterprise_monthly" } }] },
        },
      },
    });

    const result = handleWebhook("body", "sig_test");

    expect(result.event).toBe("customer.subscription.updated");
    expect(result.type).toBe("subscription");
    expect(result.tier).toBe("enterprise");
    expect(result.status).toBe("active");
  });

  it("handles customer.subscription.deleted", () => {
    mockConstructEvent.mockReturnValue({
      type: "customer.subscription.deleted",
      data: {
        object: {
          id: "sub_del",
          customer: "cus_789",
        },
      },
    });

    const result = handleWebhook("body", "sig_test");

    expect(result.event).toBe("customer.subscription.deleted");
    expect(result.type).toBe("subscription");
    expect(result.subscriptionId).toBe("sub_del");
    expect(result.status).toBe("canceled");
  });

  it("handles invoice.payment_succeeded", () => {
    mockConstructEvent.mockReturnValue({
      type: "invoice.payment_succeeded",
      data: {
        object: {
          subscription: "sub_inv",
          customer: "cus_inv",
          lines: {
            data: [{ period: { end: 1700000000 } }],
          },
        },
      },
    });

    const result = handleWebhook("body", "sig_test");

    expect(result.event).toBe("invoice.payment_succeeded");
    expect(result.type).toBe("subscription");
    expect(result.subscriptionId).toBe("sub_inv");
    expect(result.periodEnd).toBeDefined();
  });

  it("handles invoice.payment_failed", () => {
    mockConstructEvent.mockReturnValue({
      type: "invoice.payment_failed",
      data: {
        object: {
          subscription: "sub_fail",
          customer: "cus_fail",
        },
      },
    });

    const result = handleWebhook("body", "sig_test");

    expect(result.event).toBe("invoice.payment_failed");
    expect(result.type).toBe("subscription");
    expect(result.status).toBe("past_due");
  });

  it("ignores unhandled event types", () => {
    mockConstructEvent.mockReturnValue({
      type: "payment_intent.succeeded",
      data: { object: {} },
    });

    const result = handleWebhook("body", "sig_test");

    expect(result.event).toBe("payment_intent.succeeded");
    expect(result.type).toBe("ignored");
  });

  it("throws when STRIPE_WEBHOOK_SECRET is missing", () => {
    delete process.env["STRIPE_WEBHOOK_SECRET"];

    expect(() => handleWebhook("body", "sig_test")).toThrow(
      "STRIPE_WEBHOOK_SECRET environment variable is required",
    );
  });

  it("throws when signature verification fails", () => {
    mockConstructEvent.mockImplementation(() => {
      throw new Error("Invalid signature");
    });

    expect(() => handleWebhook("body", "invalid_sig")).toThrow(
      "Invalid signature",
    );
  });

  it("accepts Buffer body", () => {
    mockConstructEvent.mockReturnValue({
      type: "checkout.session.completed",
      data: {
        object: { metadata: { fixId: "fix-buf" } },
      },
    });

    const body = Buffer.from("payload");
    const result = handleWebhook(body, "sig_test");

    expect(result.fixId).toBe("fix-buf");
    expect(mockConstructEvent).toHaveBeenCalledWith(
      body,
      "sig_test",
      "whsec_test_secret",
    );
  });
});
