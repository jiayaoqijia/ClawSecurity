import { getContract, type GetContractReturnType, type Hex } from "viem";
import { getCryptoClient } from "./client.js";
import { ESCROW_ADDRESS } from "./constants.js";

export const escrowAbi = [
  {
    type: "constructor",
    inputs: [{ name: "_usdc", type: "address" }],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "usdc",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "deposits",
    inputs: [{ name: "fixId", type: "bytes32" }],
    outputs: [
      { name: "depositor", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "released", type: "bool" },
      { name: "refunded", type: "bool" },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "deposit",
    inputs: [
      { name: "fixId", type: "bytes32" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "release",
    inputs: [{ name: "fixId", type: "bytes32" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "refund",
    inputs: [{ name: "fixId", type: "bytes32" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "event",
    name: "Deposited",
    inputs: [
      { name: "fixId", type: "bytes32", indexed: true },
      { name: "depositor", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "Released",
    inputs: [
      { name: "fixId", type: "bytes32", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "Refunded",
    inputs: [
      { name: "fixId", type: "bytes32", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
] as const;

export function getEscrowContract(
  address: Hex = ESCROW_ADDRESS,
): GetContractReturnType<typeof escrowAbi> {
  const client = getCryptoClient();
  return getContract({ address, abi: escrowAbi, client });
}

export async function checkDeposit(fixId: Hex) {
  const client = getCryptoClient();
  const [depositor, amount, released, refunded] = await client.readContract({
    address: ESCROW_ADDRESS,
    abi: escrowAbi,
    functionName: "deposits",
    args: [fixId],
  });
  return { depositor, amount, released, refunded };
}

export async function verifyPayment(txHash: Hex) {
  const client = getCryptoClient();
  const receipt = await client.getTransactionReceipt({ hash: txHash });
  if (receipt.status !== "success") {
    throw new Error(`Transaction ${txHash} failed`);
  }
  const block = await client.getBlock({ blockNumber: receipt.blockNumber });
  const latest = await client.getBlockNumber();
  const confirmations = latest - block.number;
  if (confirmations < 1n) {
    throw new Error(`Transaction ${txHash} has 0 confirmations`);
  }
  return { txHash, blockNumber: receipt.blockNumber, confirmations };
}
