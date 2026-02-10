/** USDC contract address on Base L2 */
export const USDC_ADDRESS =
  "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const;

/** ClawEscrow contract address on Base L2 (set after deployment) */
export const ESCROW_ADDRESS =
  "0x0000000000000000000000000000000000000000" as const;

/** Price per LOC in USDC micro-units (6 decimals). $0.01 = 10_000 */
export const PRICE_PER_LOC_USDC = 10_000n;

/** USDC decimals */
export const USDC_DECIMALS = 6;

/** Minimal ERC-20 ABI for approve + allowance + balanceOf */
export const erc20Abi = [
  {
    type: "function",
    name: "approve",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "allowance",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "balanceOf",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
] as const;

/** ClawSubscription contract address on Base L2 (set after deployment) */
export const SUBSCRIPTION_ADDRESS =
  "0x0000000000000000000000000000000000000000" as const;

/** ClawSubscription contract ABI */
export const subscriptionAbi = [
  {
    type: "function",
    name: "subscribe",
    inputs: [
      { name: "userId", type: "bytes32" },
      { name: "amount", type: "uint256" },
      { name: "months", type: "uint256" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "subscriptions",
    inputs: [{ name: "userId", type: "bytes32" }],
    outputs: [
      { name: "subscriber", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "expiresAt", type: "uint256" },
      { name: "active", type: "bool" },
    ],
    stateMutability: "view",
  },
  {
    type: "event",
    name: "Subscribed",
    inputs: [
      { name: "userId", type: "bytes32", indexed: true },
      { name: "subscriber", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
      { name: "expiresAt", type: "uint256", indexed: false },
    ],
  },
] as const;

/** Escrow contract ABI */
export const escrowAbi = [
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
    type: "event",
    name: "Deposited",
    inputs: [
      { name: "fixId", type: "bytes32", indexed: true },
      { name: "depositor", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
] as const;
