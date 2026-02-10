import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("./client.js", () => ({
  getCryptoClient: vi.fn(),
}));

vi.mock("./constants.js", () => ({
  SUBSCRIPTION_ADDRESS: "0x0000000000000000000000000000000000000000",
}));

const { getCryptoClient } = await import("./client.js");
const { checkSubscription, verifySubscriptionPayment } = await import(
  "./subscription-escrow.js"
);

describe("subscription-escrow", () => {
  const mockReadContract = vi.fn();
  const mockGetTransactionReceipt = vi.fn();
  const mockGetBlock = vi.fn();
  const mockGetBlockNumber = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCryptoClient).mockReturnValue({
      readContract: mockReadContract,
      getTransactionReceipt: mockGetTransactionReceipt,
      getBlock: mockGetBlock,
      getBlockNumber: mockGetBlockNumber,
    } as never);
  });

  describe("checkSubscription", () => {
    it("returns subscription state from contract", async () => {
      mockReadContract.mockResolvedValue([
        "0x1234567890123456789012345678901234567890",
        19_000_000n,
        1700000000n,
        true,
      ]);

      const result = await checkSubscription("0x" + "ab".repeat(32));

      expect(result.subscriber).toBe("0x1234567890123456789012345678901234567890");
      expect(result.monthlyAmount).toBe(19_000_000n);
      expect(result.paidUntil).toBe(1700000000n);
      expect(result.active).toBe(true);
    });

    it("returns inactive subscription", async () => {
      mockReadContract.mockResolvedValue([
        "0x0000000000000000000000000000000000000000",
        0n,
        0n,
        false,
      ]);

      const result = await checkSubscription("0x" + "00".repeat(32));

      expect(result.active).toBe(false);
      expect(result.monthlyAmount).toBe(0n);
    });
  });

  describe("verifySubscriptionPayment", () => {
    it("verifies a successful transaction", async () => {
      mockGetTransactionReceipt.mockResolvedValue({
        status: "success",
        blockNumber: 100n,
      });
      mockGetBlock.mockResolvedValue({ number: 100n });
      mockGetBlockNumber.mockResolvedValue(105n);

      const result = await verifySubscriptionPayment("0xabc123" as `0x${string}`);

      expect(result.txHash).toBe("0xabc123");
      expect(result.blockNumber).toBe(100n);
      expect(result.confirmations).toBe(5n);
    });

    it("throws for failed transaction", async () => {
      mockGetTransactionReceipt.mockResolvedValue({
        status: "reverted",
        blockNumber: 100n,
      });

      await expect(
        verifySubscriptionPayment("0xfailed" as `0x${string}`),
      ).rejects.toThrow("Transaction 0xfailed failed");
    });

    it("throws for zero-confirmation transaction", async () => {
      mockGetTransactionReceipt.mockResolvedValue({
        status: "success",
        blockNumber: 100n,
      });
      mockGetBlock.mockResolvedValue({ number: 100n });
      mockGetBlockNumber.mockResolvedValue(100n);

      await expect(
        verifySubscriptionPayment("0xpending" as `0x${string}`),
      ).rejects.toThrow("has 0 confirmations");
    });
  });
});
