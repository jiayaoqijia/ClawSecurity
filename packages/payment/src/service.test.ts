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
});
