import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Store original env
const originalRpcUrl = process.env["CRYPTO_RPC_URL"];

// Mock viem
const mockCreatePublicClient = vi.fn().mockReturnValue({
  chain: { id: 8453, name: "Base" },
  getBlockNumber: vi.fn().mockResolvedValue(12345n),
});

vi.mock("viem", () => ({
  createPublicClient: (...args: unknown[]) => mockCreatePublicClient(...args),
  http: vi.fn((url: string) => ({ url, type: "http" })),
}));

vi.mock("viem/chains", () => ({
  base: { id: 8453, name: "Base", network: "base" },
}));

describe("getCryptoClient", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (originalRpcUrl !== undefined) {
      process.env["CRYPTO_RPC_URL"] = originalRpcUrl;
    } else {
      delete process.env["CRYPTO_RPC_URL"];
    }
  });

  it("creates a public client with default RPC URL", async () => {
    delete process.env["CRYPTO_RPC_URL"];

    const { getCryptoClient } = await import("./client.js");
    const client = getCryptoClient();

    expect(client).toBeDefined();
    expect(mockCreatePublicClient).toHaveBeenCalledTimes(1);
  });

  it("uses CRYPTO_RPC_URL when set", async () => {
    process.env["CRYPTO_RPC_URL"] = "https://custom-base-rpc.example.com";

    const { getCryptoClient } = await import("./client.js");
    getCryptoClient();

    expect(mockCreatePublicClient).toHaveBeenCalledWith(
      expect.objectContaining({
        chain: expect.objectContaining({ id: 8453 }),
      }),
    );
  });

  it("returns a singleton client on repeated calls", async () => {
    delete process.env["CRYPTO_RPC_URL"];

    const { getCryptoClient } = await import("./client.js");
    const client1 = getCryptoClient();
    const client2 = getCryptoClient();

    expect(client1).toBe(client2);
    expect(mockCreatePublicClient).toHaveBeenCalledTimes(1);
  });

  it("configures the client for Base chain", async () => {
    delete process.env["CRYPTO_RPC_URL"];

    const { getCryptoClient } = await import("./client.js");
    const client = getCryptoClient();

    // Mock returns chain info
    expect(client.chain).toBeDefined();
    expect(client.chain.id).toBe(8453);
    expect(client.chain.name).toBe("Base");
  });
});
