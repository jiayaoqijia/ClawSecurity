import type { Hex } from "viem";
import { getCryptoClient } from "./client.js";
import { SUBSCRIPTION_ADDRESS } from "./constants.js";

export const clawSubscriptionAbi = [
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
    name: "subscriptions",
    inputs: [{ name: "userId", type: "bytes32" }],
    outputs: [
      { name: "subscriber", type: "address" },
      { name: "monthlyAmount", type: "uint256" },
      { name: "paidUntil", type: "uint256" },
      { name: "active", type: "bool" },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "subscribe",
    inputs: [
      { name: "userId", type: "bytes32" },
      { name: "amount", type: "uint256" },
      { name: "months", type: "uint8" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "renew",
    inputs: [
      { name: "userId", type: "bytes32" },
      { name: "months", type: "uint8" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "cancel",
    inputs: [{ name: "userId", type: "bytes32" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "withdraw",
    inputs: [{ name: "amount", type: "uint256" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
] as const;

export async function checkSubscription(userId: string) {
  const client = getCryptoClient();
  const userIdBytes = userId as Hex;
  const [subscriber, monthlyAmount, paidUntil, active] =
    await client.readContract({
      address: SUBSCRIPTION_ADDRESS,
      abi: clawSubscriptionAbi,
      functionName: "subscriptions",
      args: [userIdBytes],
    });
  return { subscriber, monthlyAmount, paidUntil, active };
}

export async function verifySubscriptionPayment(txHash: Hex) {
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
