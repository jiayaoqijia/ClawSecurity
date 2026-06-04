import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the client module
vi.mock("./client.js", () => ({
  getStripeClient: vi.fn(),
}));

const { getStripeClient } = await import("./client.js");
const { createCheckoutSession } = await import("./checkout.js");

describe("createCheckoutSession", () => {
  const mockCreate = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getStripeClient).mockReturnValue({
      checkout: {
        sessions: {
          create: mockCreate,
        },
      },
    } as never);
  });

  it("creates a checkout session with correct parameters", async () => {
    mockCreate.mockResolvedValue({
      url: "https://checkout.stripe.com/session/test_123",
    });

    const url = await createCheckoutSession(
      "fix-001",
      500,
      "https://clawsecurity.altllm.ai/success",
      "https://clawsecurity.altllm.ai/cancel",
    );

    expect(url).toBe("https://checkout.stripe.com/session/test_123");
    expect(mockCreate).toHaveBeenCalledWith({
      mode: "payment",
      payment_method_types: ["card"],
      metadata: { fixId: "fix-001" },
      line_items: [
        {
          price_data: {
            currency: "usd",
            unit_amount: 500,
            product_data: {
              name: "Security Fix: fix-001",
              description: "ClawSecurity automated vulnerability remediation",
            },
          },
          quantity: 1,
        },
      ],
      success_url: "https://clawsecurity.altllm.ai/success",
      cancel_url: "https://clawsecurity.altllm.ai/cancel",
    });
  });

  it("passes fixId in metadata", async () => {
    mockCreate.mockResolvedValue({ url: "https://stripe.com/test" });

    await createCheckoutSession("my-fix-id", 100, "http://ok", "http://cancel");

    const callArgs = mockCreate.mock.calls[0]![0];
    expect(callArgs.metadata).toEqual({ fixId: "my-fix-id" });
  });

  it("sets correct unit_amount from priceCents", async () => {
    mockCreate.mockResolvedValue({ url: "https://stripe.com/test" });

    await createCheckoutSession("fix-002", 1234, "http://ok", "http://cancel");

    const callArgs = mockCreate.mock.calls[0]![0];
    expect(callArgs.line_items[0].price_data.unit_amount).toBe(1234);
  });

  it("returns the session URL", async () => {
    mockCreate.mockResolvedValue({
      url: "https://checkout.stripe.com/pay/cs_test_abc",
    });

    const url = await createCheckoutSession(
      "fix-003",
      200,
      "http://success",
      "http://cancel",
    );

    expect(url).toBe("https://checkout.stripe.com/pay/cs_test_abc");
  });

  it("propagates Stripe SDK errors", async () => {
    mockCreate.mockRejectedValue(new Error("Stripe rate limit exceeded"));

    await expect(
      createCheckoutSession("fix-err", 100, "http://ok", "http://cancel"),
    ).rejects.toThrow("Stripe rate limit exceeded");
  });
});
