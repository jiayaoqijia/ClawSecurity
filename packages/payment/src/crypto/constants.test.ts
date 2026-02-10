import { describe, it, expect } from "vitest";
import {
  USDC_ADDRESS,
  ESCROW_ADDRESS,
  SUBSCRIPTION_ADDRESS,
  PRICE_PER_LOC_USDC,
  SUBSCRIPTION_PRICES_USDC,
} from "./constants.js";

describe("USDC_ADDRESS", () => {
  it("is a valid Ethereum address format", () => {
    expect(USDC_ADDRESS).toMatch(/^0x[0-9a-fA-F]{40}$/);
  });

  it("matches the official USDC address on Base L2", () => {
    expect(USDC_ADDRESS).toBe(
      "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    );
  });

  it("is a readonly constant", () => {
    // TypeScript ensures this at compile time via `as const`
    const addr: string = USDC_ADDRESS;
    expect(typeof addr).toBe("string");
  });
});

describe("ESCROW_ADDRESS", () => {
  it("is a valid Ethereum address format", () => {
    expect(ESCROW_ADDRESS).toMatch(/^0x[0-9a-fA-F]{40}$/);
  });

  it("is a zero address placeholder before deployment", () => {
    expect(ESCROW_ADDRESS).toBe(
      "0x0000000000000000000000000000000000000000",
    );
  });
});

describe("SUBSCRIPTION_ADDRESS", () => {
  it("is a valid Ethereum address format", () => {
    expect(SUBSCRIPTION_ADDRESS).toMatch(/^0x[0-9a-fA-F]{40}$/);
  });

  it("is a zero address placeholder before deployment", () => {
    expect(SUBSCRIPTION_ADDRESS).toBe(
      "0x0000000000000000000000000000000000000000",
    );
  });
});

describe("PRICE_PER_LOC_USDC", () => {
  it("is a bigint value", () => {
    expect(typeof PRICE_PER_LOC_USDC).toBe("bigint");
  });

  it("equals 10_000 (representing $0.01 with 6 USDC decimals)", () => {
    expect(PRICE_PER_LOC_USDC).toBe(10_000n);
  });

  it("can be used in bigint arithmetic", () => {
    const locCount = 50n;
    const totalPrice = PRICE_PER_LOC_USDC * locCount;
    expect(totalPrice).toBe(500_000n);
  });

  it("represents the correct dollar amount ($0.01 per LOC)", () => {
    // USDC has 6 decimals, so 10_000 / 1_000_000 = 0.01
    const dollars = Number(PRICE_PER_LOC_USDC) / 1_000_000;
    expect(dollars).toBeCloseTo(0.01);
  });
});

describe("SUBSCRIPTION_PRICES_USDC", () => {
  it("has entries for all three tiers", () => {
    expect(SUBSCRIPTION_PRICES_USDC).toHaveProperty("free");
    expect(SUBSCRIPTION_PRICES_USDC).toHaveProperty("pro");
    expect(SUBSCRIPTION_PRICES_USDC).toHaveProperty("enterprise");
  });

  it("free tier is 0 USDC", () => {
    expect(SUBSCRIPTION_PRICES_USDC.free).toBe(0n);
  });

  it("pro tier is $19 in USDC micro-units", () => {
    expect(SUBSCRIPTION_PRICES_USDC.pro).toBe(19_000_000n);
    const dollars = Number(SUBSCRIPTION_PRICES_USDC.pro) / 1_000_000;
    expect(dollars).toBe(19);
  });

  it("enterprise tier is $99 in USDC micro-units", () => {
    expect(SUBSCRIPTION_PRICES_USDC.enterprise).toBe(99_000_000n);
    const dollars = Number(SUBSCRIPTION_PRICES_USDC.enterprise) / 1_000_000;
    expect(dollars).toBe(99);
  });
});
