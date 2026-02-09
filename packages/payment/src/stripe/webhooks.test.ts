import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the client module
vi.mock("./client.js", () => ({
  getStripeClient: vi.fn(),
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

  it("handles checkout.session.completed event with fixId", () => {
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
    expect(result.fixId).toBe("fix-001");
    expect(result.status).toBe("completed");
    expect(mockConstructEvent).toHaveBeenCalledWith(
      "body",
      "sig_test",
      "whsec_test_secret",
    );
  });

  it("handles checkout.session.completed without fixId metadata", () => {
    mockConstructEvent.mockReturnValue({
      type: "checkout.session.completed",
      data: {
        object: {
          metadata: {},
        },
      },
    });

    const result = handleWebhook("body", "sig_test");

    expect(result.event).toBe("checkout.session.completed");
    expect(result.fixId).toBeNull();
    expect(result.status).toBe("completed");
  });

  it("ignores non-checkout events", () => {
    mockConstructEvent.mockReturnValue({
      type: "payment_intent.succeeded",
      data: { object: {} },
    });

    const result = handleWebhook("body", "sig_test");

    expect(result.event).toBe("payment_intent.succeeded");
    expect(result.fixId).toBeNull();
    expect(result.status).toBe("ignored");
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
