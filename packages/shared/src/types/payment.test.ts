import { describe, it, expect } from "vitest";
import type { PaymentMethod, PaymentStatus, PriceQuote } from "./payment.js";

describe("PaymentMethod type", () => {
  it("accepts stripe as a valid method", () => {
    const method: PaymentMethod = "stripe";
    expect(method).toBe("stripe");
  });

  it("accepts crypto as a valid method", () => {
    const method: PaymentMethod = "crypto";
    expect(method).toBe("crypto");
  });

  it("can be used in an array of methods", () => {
    const methods: PaymentMethod[] = ["stripe", "crypto"];
    expect(methods).toHaveLength(2);
    expect(methods).toContain("stripe");
    expect(methods).toContain("crypto");
  });
});

describe("PaymentStatus type", () => {
  it("accepts all valid status values", () => {
    const statuses: PaymentStatus[] = [
      "pending",
      "completed",
      "failed",
      "refunded",
    ];
    expect(statuses).toHaveLength(4);
  });

  it("pending is a valid status", () => {
    const status: PaymentStatus = "pending";
    expect(status).toBe("pending");
  });

  it("completed is a valid status", () => {
    const status: PaymentStatus = "completed";
    expect(status).toBe("completed");
  });

  it("failed is a valid status", () => {
    const status: PaymentStatus = "failed";
    expect(status).toBe("failed");
  });

  it("refunded is a valid status", () => {
    const status: PaymentStatus = "refunded";
    expect(status).toBe("refunded");
  });
});

describe("PriceQuote type", () => {
  it("has all required fields", () => {
    const quote: PriceQuote = {
      fixId: "fix-001",
      locCount: 50,
      priceCents: 50,
      currency: "usd",
    };
    expect(quote.fixId).toBe("fix-001");
    expect(quote.locCount).toBe(50);
    expect(quote.priceCents).toBe(50);
    expect(quote.currency).toBe("usd");
  });

  it("price reflects $0.01 per LOC", () => {
    const locCount = 100;
    const quote: PriceQuote = {
      fixId: "fix-002",
      locCount,
      priceCents: locCount, // $0.01/LOC = 1 cent per LOC
      currency: "usd",
    };
    expect(quote.priceCents).toBe(quote.locCount);
  });
});
