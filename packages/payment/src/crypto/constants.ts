import type { SubscriptionTier } from "@clawsec/shared";

/** USDC contract address on Base L2 */
export const USDC_ADDRESS =
  "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const;

/** ClawEscrow contract address on Base L2 (set after deployment) */
export const ESCROW_ADDRESS =
  "0x0000000000000000000000000000000000000000" as const;

/** ClawSubscription contract address on Base L2 (set after deployment) */
export const SUBSCRIPTION_ADDRESS =
  "0x0000000000000000000000000000000000000000" as const;

/** @deprecated Use SUBSCRIPTION_PRICES_USDC instead */
export const PRICE_PER_LOC_USDC = 10_000n;

/** Monthly subscription prices in USDC micro-units (6 decimals). */
export const SUBSCRIPTION_PRICES_USDC: Record<SubscriptionTier, bigint> = {
  free: 0n,
  pro: 0n,                // Coming soon
  enterprise: 0n,          // Coming soon
};
