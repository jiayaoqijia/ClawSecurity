/** Subscription tier identifiers. */
export type SubscriptionTier = "free" | "pro" | "enterprise";

/** Subscription lifecycle status. */
export type SubscriptionStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "canceled"
  | "incomplete"
  | "expired";

/** Payment method used for subscription billing. */
export type SubscriptionPaymentMethod = "stripe" | "crypto";

/** Per-tier feature limits. -1 means unlimited, 0 means none. */
export interface PlanLimits {
  scansPerMonth: number;
  fixesPerMonth: number;
  priorityQueue: boolean;
  teamMembers: number;
  apiAccess: boolean;
  dedicatedSupport: boolean;
}

/** Static plan definition -- single source of truth for tier config. */
export interface PlanDefinition {
  tier: SubscriptionTier;
  name: string;
  priceMonthlyUsd: number;
  priceMonthlyUsdc: bigint;
  stripePriceId: string | null;
  features: string[];
  limits: PlanLimits;
  comingSoon?: boolean;
}

/** A subscription record as stored/returned by the API. */
export interface Subscription {
  id: string;
  userId: string;
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  paymentMethod: SubscriptionPaymentMethod | null;
  stripeSubscriptionId: string | null;
  stripeCustomerId: string | null;
  cryptoWalletAddress: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  fixesUsedThisMonth: number;
  usageResetAt: string;
  createdAt: string;
  updatedAt: string;
}

/** Lightweight subscription summary included in user profile / API checks. */
export interface SubscriptionSummary {
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  limits: PlanLimits;
}

/** Current-period usage counters. */
export interface UsageSummary {
  fixesUsedThisMonth: number;
  fixesRemaining: number;
  scansThisMonth: number;
  periodEnd: string;
}
