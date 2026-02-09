import { describe, it, expect, vi, beforeEach } from "vitest";
import { createPayment, verifyPayment } from "./service.js";

// Mock Stripe checkout
vi.mock("./stripe/checkout.js", () => ({
  createCheckoutSession: vi.fn().mockResolvedValue("https://checkout.stripe.com/test-session"),
}));

// Mock crypto escrow
vi.mock("./crypto/escrow.js", () => ({
  verifyPayment: vi.fn().mockResolvedValue({
    txHash: "0xabc",
    blockNumber: 100n,
    confirmations: 5n,
  }),
  checkDeposit: vi.fn().mockResolvedValue({
    depositor: "0xBEEF",
    amount: 200n,
    released: false,
    refunded: false,
  }),
}));

// Mock shared
vi.mock("@clawsec/shared", () => ({
  generateId: vi.fn().mockReturnValue("test-payment-id"),
}));

describe("createPayment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("routes stripe payments to Stripe Checkout", async () => {
    const result = await createPayment({
      fixId: "fix-001",
      method: "stripe",
      locCount: 150,
    });

    expect(result.method).toBe("stripe");
    expect(result.status).toBe("pending");
    expect(result.redirectUrl).toBe("https://checkout.stripe.com/test-session");
    expect(result.paymentId).toBe("test-payment-id");
  });

  it("routes crypto payments with txHash to verification", async () => {
    const result = await createPayment({
      fixId: "fix-002",
      method: "crypto",
      locCount: 200,
      txHash: "0xabc",
    });

    expect(result.method).toBe("crypto");
    expect(result.status).toBe("completed");
    expect(result.txHash).toBe("0xabc");
  });

  it("returns pending for crypto without txHash", async () => {
    const result = await createPayment({
      fixId: "fix-003",
      method: "crypto",
      locCount: 100,
    });

    expect(result.method).toBe("crypto");
    expect(result.status).toBe("pending");
    expect(result.txHash).toBeUndefined();
  });
});

describe("verifyPayment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns pending for stripe (webhook-driven)", async () => {
    const result = await verifyPayment("pay-001", "stripe");

    expect(result.method).toBe("stripe");
    expect(result.status).toBe("pending");
  });

  it("verifies crypto payment with txHash", async () => {
    const result = await verifyPayment("pay-002", "crypto", "0xabc");

    expect(result.method).toBe("crypto");
    expect(result.status).toBe("completed");
    expect(result.txHash).toBe("0xabc");
  });

  it("returns pending for crypto without txHash", async () => {
    const result = await verifyPayment("pay-003", "crypto");

    expect(result.method).toBe("crypto");
    expect(result.status).toBe("pending");
  });

  it("returns failed for crypto verification error", async () => {
    const { verifyPayment: mockVerify } = await import("./crypto/escrow.js");
    vi.mocked(mockVerify).mockRejectedValueOnce(new Error("tx failed"));

    const result = await verifyPayment("pay-004", "crypto", "0xbad");

    expect(result.method).toBe("crypto");
    expect(result.status).toBe("failed");
  });

  it("includes txHash in failed verification result", async () => {
    const { verifyPayment: mockVerify } = await import("./crypto/escrow.js");
    vi.mocked(mockVerify).mockRejectedValueOnce(new Error("tx reverted"));

    const result = await verifyPayment("pay-005", "crypto", "0xreverted");

    expect(result.txHash).toBe("0xreverted");
  });

  it("returns paymentId in all verify results", async () => {
    const result1 = await verifyPayment("pay-a", "stripe");
    expect(result1.paymentId).toBe("pay-a");

    const result2 = await verifyPayment("pay-b", "crypto");
    expect(result2.paymentId).toBe("pay-b");
  });
});

describe("createPayment (extended)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses custom successUrl and cancelUrl for stripe", async () => {
    const { createCheckoutSession } = await import("./stripe/checkout.js");

    await createPayment({
      fixId: "fix-custom",
      method: "stripe",
      locCount: 50,
      successUrl: "https://example.com/success",
      cancelUrl: "https://example.com/cancel",
    });

    expect(vi.mocked(createCheckoutSession)).toHaveBeenCalledWith(
      "fix-custom",
      50,
      "https://example.com/success",
      "https://example.com/cancel",
    );
  });

  it("uses default URLs when successUrl and cancelUrl not provided", async () => {
    const { createCheckoutSession } = await import("./stripe/checkout.js");

    await createPayment({
      fixId: "fix-defaults",
      method: "stripe",
      locCount: 10,
    });

    expect(vi.mocked(createCheckoutSession)).toHaveBeenCalledWith(
      "fix-defaults",
      10,
      "https://clawsecurity.com/fix/success",
      "https://clawsecurity.com/fix/cancel",
    );
  });

  it("calculates priceCents as 1 cent per LOC", async () => {
    const { createCheckoutSession } = await import("./stripe/checkout.js");

    await createPayment({
      fixId: "fix-price",
      method: "stripe",
      locCount: 250,
    });

    // priceCents = locCount (1 cent per LOC)
    expect(vi.mocked(createCheckoutSession)).toHaveBeenCalledWith(
      "fix-price",
      250,
      expect.any(String),
      expect.any(String),
    );
  });

  it("throws when crypto escrow deposit not found", async () => {
    const { checkDeposit } = await import("./crypto/escrow.js");
    vi.mocked(checkDeposit).mockResolvedValueOnce({
      depositor: "0x0000",
      amount: 0n,
      released: false,
      refunded: false,
    });

    await expect(
      createPayment({
        fixId: "fix-no-deposit",
        method: "crypto",
        locCount: 100,
        txHash: "0xabc",
      }),
    ).rejects.toThrow("Escrow deposit not found for this fix");
  });

  it("returns paymentId for all payment types", async () => {
    const stripeResult = await createPayment({
      fixId: "fix-s1",
      method: "stripe",
      locCount: 10,
    });
    expect(stripeResult.paymentId).toBe("test-payment-id");

    const cryptoResult = await createPayment({
      fixId: "fix-c1",
      method: "crypto",
      locCount: 10,
    });
    expect(cryptoResult.paymentId).toBe("test-payment-id");
  });
});
