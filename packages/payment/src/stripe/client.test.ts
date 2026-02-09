import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Store original env
const originalEnv = process.env["STRIPE_SECRET_KEY"];

// Mock Stripe SDK -- must be a class since source code uses `new Stripe()`
vi.mock("stripe", () => {
  class MockStripe {
    _apiKey: string;
    customers = { list: vi.fn() };
    constructor(key: string) {
      this._apiKey = key;
    }
  }
  return { default: MockStripe };
});

describe("getStripeClient", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  afterEach(() => {
    // Restore original env
    if (originalEnv !== undefined) {
      process.env["STRIPE_SECRET_KEY"] = originalEnv;
    } else {
      delete process.env["STRIPE_SECRET_KEY"];
    }
  });

  it("creates a Stripe client when STRIPE_SECRET_KEY is set", async () => {
    process.env["STRIPE_SECRET_KEY"] = "sk_test_fake_key_12345";

    const { getStripeClient } = await import("./client.js");
    const client = getStripeClient();

    expect(client).toBeDefined();
  });

  it("throws when STRIPE_SECRET_KEY is missing", async () => {
    delete process.env["STRIPE_SECRET_KEY"];

    const { getStripeClient } = await import("./client.js");

    expect(() => getStripeClient()).toThrow(
      "STRIPE_SECRET_KEY environment variable is required",
    );
  });

  it("returns a singleton client on repeated calls", async () => {
    process.env["STRIPE_SECRET_KEY"] = "sk_test_fake_key_12345";

    const { getStripeClient } = await import("./client.js");
    const client1 = getStripeClient();
    const client2 = getStripeClient();

    expect(client1).toBe(client2);
  });

  it("passes the API key to the Stripe constructor", async () => {
    process.env["STRIPE_SECRET_KEY"] = "sk_test_specific_key";

    const { getStripeClient } = await import("./client.js");
    const client = getStripeClient();

    // The mock stores the key in _apiKey
    expect((client as unknown as { _apiKey: string })._apiKey).toBe(
      "sk_test_specific_key",
    );
  });
});
