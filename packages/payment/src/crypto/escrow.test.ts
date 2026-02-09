import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock viem
vi.mock("viem", () => ({
  getContract: vi.fn().mockReturnValue({ address: "0x0000" }),
}));

// Mock the client module
vi.mock("./client.js", () => ({
  getCryptoClient: vi.fn(),
}));

// Mock constants
vi.mock("./constants.js", () => ({
  ESCROW_ADDRESS: "0x0000000000000000000000000000000000000000" as const,
}));

const { getCryptoClient } = await import("./client.js");
const { getEscrowContract, checkDeposit, verifyPayment } = await import(
  "./escrow.js"
);

describe("getEscrowContract", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCryptoClient).mockReturnValue({} as never);
  });

  it("returns a contract instance", () => {
    const contract = getEscrowContract();
    expect(contract).toBeDefined();
  });

  it("uses custom address when provided", () => {
    const contract = getEscrowContract("0x1234" as `0x${string}`);
    expect(contract).toBeDefined();
  });
});

describe("checkDeposit", () => {
  const mockReadContract = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCryptoClient).mockReturnValue({
      readContract: mockReadContract,
    } as never);
  });

  it("returns deposit info for a given fixId", async () => {
    mockReadContract.mockResolvedValue([
      "0xDEADBEEF",
      200n,
      false,
      false,
    ]);

    const result = await checkDeposit("0xabc123" as `0x${string}`);

    expect(result.depositor).toBe("0xDEADBEEF");
    expect(result.amount).toBe(200n);
    expect(result.released).toBe(false);
    expect(result.refunded).toBe(false);
  });

  it("returns zero amount when no deposit exists", async () => {
    mockReadContract.mockResolvedValue([
      "0x0000000000000000000000000000000000000000",
      0n,
      false,
      false,
    ]);

    const result = await checkDeposit("0xfff" as `0x${string}`);

    expect(result.amount).toBe(0n);
  });

  it("returns released=true for released deposits", async () => {
    mockReadContract.mockResolvedValue([
      "0xBEEF",
      100n,
      true,
      false,
    ]);

    const result = await checkDeposit("0xabc" as `0x${string}`);

    expect(result.released).toBe(true);
    expect(result.refunded).toBe(false);
  });

  it("returns refunded=true for refunded deposits", async () => {
    mockReadContract.mockResolvedValue([
      "0xBEEF",
      100n,
      false,
      true,
    ]);

    const result = await checkDeposit("0xabc" as `0x${string}`);

    expect(result.released).toBe(false);
    expect(result.refunded).toBe(true);
  });

  it("propagates RPC errors", async () => {
    mockReadContract.mockRejectedValue(new Error("RPC timeout"));

    await expect(checkDeposit("0xbad" as `0x${string}`)).rejects.toThrow(
      "RPC timeout",
    );
  });
});

describe("verifyPayment", () => {
  const mockGetTransactionReceipt = vi.fn();
  const mockGetBlock = vi.fn();
  const mockGetBlockNumber = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCryptoClient).mockReturnValue({
      getTransactionReceipt: mockGetTransactionReceipt,
      getBlock: mockGetBlock,
      getBlockNumber: mockGetBlockNumber,
    } as never);
  });

  it("verifies a successful transaction", async () => {
    mockGetTransactionReceipt.mockResolvedValue({
      status: "success",
      blockNumber: 100n,
    });
    mockGetBlock.mockResolvedValue({ number: 100n });
    mockGetBlockNumber.mockResolvedValue(105n);

    const result = await verifyPayment("0xabc" as `0x${string}`);

    expect(result.txHash).toBe("0xabc");
    expect(result.blockNumber).toBe(100n);
    expect(result.confirmations).toBe(5n);
  });

  it("throws when transaction failed", async () => {
    mockGetTransactionReceipt.mockResolvedValue({
      status: "reverted",
      blockNumber: 50n,
    });

    await expect(
      verifyPayment("0xbad" as `0x${string}`),
    ).rejects.toThrow("Transaction 0xbad failed");
  });

  it("throws when transaction has 0 confirmations", async () => {
    mockGetTransactionReceipt.mockResolvedValue({
      status: "success",
      blockNumber: 200n,
    });
    mockGetBlock.mockResolvedValue({ number: 200n });
    mockGetBlockNumber.mockResolvedValue(200n);

    await expect(
      verifyPayment("0xpending" as `0x${string}`),
    ).rejects.toThrow("0 confirmations");
  });

  it("succeeds with exactly 1 confirmation", async () => {
    mockGetTransactionReceipt.mockResolvedValue({
      status: "success",
      blockNumber: 300n,
    });
    mockGetBlock.mockResolvedValue({ number: 300n });
    mockGetBlockNumber.mockResolvedValue(301n);

    const result = await verifyPayment("0xok" as `0x${string}`);

    expect(result.confirmations).toBe(1n);
  });

  it("propagates receipt fetch errors", async () => {
    mockGetTransactionReceipt.mockRejectedValue(
      new Error("Transaction not found"),
    );

    await expect(
      verifyPayment("0xmissing" as `0x${string}`),
    ).rejects.toThrow("Transaction not found");
  });
});
