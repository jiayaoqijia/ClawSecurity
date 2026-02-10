import type { PlanDefinition, SubscriptionTier } from "../types/subscription.js";

/** Static plan definitions for all tiers. */
export const PLANS: Record<SubscriptionTier, PlanDefinition> = {
  free: {
    tier: "free",
    name: "Free",
    priceMonthlyUsd: 0,
    priceMonthlyUsdc: 0n,
    stripePriceId: null,
    features: [
      "Unlimited security scans",
      "Vulnerability reports",
      "OWASP/CWE classification",
      "Desktop agent monitoring",
    ],
    limits: {
      scansPerMonth: -1,
      fixesPerMonth: 0,
      priorityQueue: false,
      teamMembers: 0,
      apiAccess: false,
      dedicatedSupport: false,
    },
  },
  pro: {
    tier: "pro",
    name: "Pro",
    priceMonthlyUsd: 1900,
    priceMonthlyUsdc: 19_000_000n,
    stripePriceId: process.env.STRIPE_PRO_PRICE_ID ?? "price_pro_monthly",
    features: [
      "Unlimited security scans",
      "5 fix patches per month",
      "Priority scan queue",
      "Email support",
    ],
    limits: {
      scansPerMonth: -1,
      fixesPerMonth: 5,
      priorityQueue: true,
      teamMembers: 0,
      apiAccess: false,
      dedicatedSupport: false,
    },
    comingSoon: true,
  },
  enterprise: {
    tier: "enterprise",
    name: "Enterprise",
    priceMonthlyUsd: 9900,
    priceMonthlyUsdc: 99_000_000n,
    stripePriceId:
      process.env.STRIPE_ENTERPRISE_PRICE_ID ?? "price_enterprise_monthly",
    features: [
      "Everything in Pro",
      "Unlimited fix patches",
      "Team & org management",
      "Dedicated support",
      "Full API access",
      "Custom Semgrep rules",
    ],
    limits: {
      scansPerMonth: -1,
      fixesPerMonth: -1,
      priorityQueue: true,
      teamMembers: -1,
      apiAccess: true,
      dedicatedSupport: true,
    },
    comingSoon: true,
  },
};

/** Look up a plan by its Stripe Price ID. */
export function getPlanByStripePriceId(
  priceId: string,
): PlanDefinition | undefined {
  return Object.values(PLANS).find((p) => p.stripePriceId === priceId);
}

/** Get plan limits for a tier. */
export function getPlanLimits(tier: SubscriptionTier) {
  return PLANS[tier].limits;
}
