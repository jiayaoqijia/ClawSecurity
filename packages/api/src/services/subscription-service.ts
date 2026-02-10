import { eq } from "drizzle-orm";
import type {
  SubscriptionTier,
  SubscriptionStatus,
  SubscriptionSummary,
  UsageSummary,
  Subscription,
  SubscriptionPaymentMethod,
} from "@clawsec/shared";
import { getPlanLimits } from "@clawsec/shared";
import {
  createSubscription as createPaymentSubscription,
  cancelStripeSubscription,
  reactivateStripeSubscription,
  changeStripeSubscriptionTier,
} from "@clawsec/payment";
import type { WebhookResult } from "@clawsec/payment";
import { db } from "../db/index.js";
import { subscriptions, users } from "../db/schema.js";

function toSubscription(row: typeof subscriptions.$inferSelect): Subscription {
  return {
    id: row.id,
    userId: row.userId,
    tier: row.tier as SubscriptionTier,
    status: row.status as SubscriptionStatus,
    paymentMethod: (row.paymentMethod as SubscriptionPaymentMethod) ?? null,
    stripeSubscriptionId: row.stripeSubscriptionId ?? null,
    stripeCustomerId: row.stripeCustomerId ?? null,
    cryptoWalletAddress: row.cryptoWalletAddress ?? null,
    currentPeriodStart: row.currentPeriodStart?.toISOString() ?? "",
    currentPeriodEnd: row.currentPeriodEnd?.toISOString() ?? "",
    cancelAtPeriodEnd: row.cancelAtPeriodEnd,
    fixesUsedThisMonth: row.fixesUsedThisMonth,
    usageResetAt: row.usageResetAt?.toISOString() ?? "",
    createdAt: row.createdAt?.toISOString() ?? "",
    updatedAt: row.updatedAt?.toISOString() ?? "",
  };
}

export async function getSubscription(userId: string): Promise<Subscription | null> {
  const [row] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId));
  return row ? toSubscription(row) : null;
}

export async function getSubscriptionSummary(userId: string): Promise<SubscriptionSummary> {
  const sub = await getSubscription(userId);
  if (!sub) {
    return {
      tier: "free",
      status: "active",
      currentPeriodEnd: "",
      cancelAtPeriodEnd: false,
      limits: getPlanLimits("free"),
    };
  }
  return {
    tier: sub.tier,
    status: sub.status,
    currentPeriodEnd: sub.currentPeriodEnd,
    cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
    limits: getPlanLimits(sub.tier),
  };
}

export async function getUsageSummary(userId: string): Promise<UsageSummary> {
  const sub = await getSubscription(userId);
  const limits = getPlanLimits(sub?.tier ?? "free");
  const fixesUsed = sub?.fixesUsedThisMonth ?? 0;
  const fixesRemaining = limits.fixesPerMonth === -1
    ? -1
    : Math.max(0, limits.fixesPerMonth - fixesUsed);

  return {
    fixesUsedThisMonth: fixesUsed,
    fixesRemaining,
    scansThisMonth: 0, // scans are unlimited, placeholder
    periodEnd: sub?.currentPeriodEnd ?? "",
  };
}

export async function createFreeSubscription(userId: string): Promise<Subscription> {
  const now = new Date();
  const periodEnd = new Date(now);
  periodEnd.setMonth(periodEnd.getMonth() + 1);

  const [row] = await db
    .insert(subscriptions)
    .values({
      userId,
      tier: "free",
      status: "active",
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      usageResetAt: periodEnd,
    })
    .returning();

  if (!row) throw new Error("Failed to create subscription");
  return toSubscription(row);
}

export async function startSubscription(
  userId: string,
  tier: SubscriptionTier,
  method: SubscriptionPaymentMethod,
  opts?: { successUrl?: string; cancelUrl?: string },
) {
  if (tier === "free") {
    throw new Error("Cannot start a paid subscription for free tier");
  }

  const [user] = await db.select().from(users).where(eq(users.id, userId));

  const result = await createPaymentSubscription(tier, method, {
    email: user?.email,
    userId,
    stripeCustomerId: user?.stripeCustomerId ?? undefined,
    successUrl: opts?.successUrl,
    cancelUrl: opts?.cancelUrl,
  });

  return result;
}

export async function handleSubscriptionWebhook(result: WebhookResult): Promise<void> {
  if (result.type !== "subscription") return;

  // Find subscription by Stripe subscription ID or customer ID
  if (result.subscriptionId) {
    const [existing] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.stripeSubscriptionId, result.subscriptionId));

    if (existing) {
      const updates: Record<string, unknown> = { updatedAt: new Date() };
      if (result.tier) updates.tier = result.tier;
      if (result.status) updates.status = result.status;
      if (result.periodEnd) updates.currentPeriodEnd = new Date(result.periodEnd);

      await db
        .update(subscriptions)
        .set(updates)
        .where(eq(subscriptions.id, existing.id));
      return;
    }
  }

  // For new subscription created events, find by customer ID
  if (result.customerId && result.event === "customer.subscription.created") {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.stripeCustomerId, result.customerId));

    if (user) {
      const now = new Date();
      const periodEnd = result.periodEnd ? new Date(result.periodEnd) : new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

      await db
        .update(subscriptions)
        .set({
          tier: result.tier ?? "pro",
          status: "active",
          paymentMethod: "stripe",
          stripeSubscriptionId: result.subscriptionId ?? null,
          stripeCustomerId: result.customerId,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          usageResetAt: periodEnd,
          fixesUsedThisMonth: 0,
          updatedAt: now,
        })
        .where(eq(subscriptions.userId, user.id));
    }
  }
}

export async function cancelSubscription(userId: string): Promise<void> {
  const sub = await getSubscription(userId);
  if (!sub) throw new Error("No subscription found");
  if (sub.tier === "free") throw new Error("Cannot cancel free subscription");

  if (sub.stripeSubscriptionId) {
    await cancelStripeSubscription(sub.stripeSubscriptionId);
  }

  await db
    .update(subscriptions)
    .set({ cancelAtPeriodEnd: true, updatedAt: new Date() })
    .where(eq(subscriptions.userId, userId));
}

export async function reactivateSubscription(userId: string): Promise<void> {
  const sub = await getSubscription(userId);
  if (!sub) throw new Error("No subscription found");
  if (!sub.cancelAtPeriodEnd) throw new Error("Subscription is not pending cancellation");

  if (sub.stripeSubscriptionId) {
    await reactivateStripeSubscription(sub.stripeSubscriptionId);
  }

  await db
    .update(subscriptions)
    .set({ cancelAtPeriodEnd: false, updatedAt: new Date() })
    .where(eq(subscriptions.userId, userId));
}

export async function changeSubscriptionTier(
  userId: string,
  newTier: SubscriptionTier,
): Promise<void> {
  const sub = await getSubscription(userId);
  if (!sub) throw new Error("No subscription found");

  if (newTier === "free") {
    // Downgrade to free = cancel
    await cancelSubscription(userId);
    return;
  }

  if (sub.stripeSubscriptionId) {
    await changeStripeSubscriptionTier(sub.stripeSubscriptionId, newTier);
  }

  await db
    .update(subscriptions)
    .set({ tier: newTier, updatedAt: new Date() })
    .where(eq(subscriptions.userId, userId));
}

export function canAccessFixes(summary: SubscriptionSummary & { fixesUsedThisMonth?: number }): boolean {
  const limits = summary.limits;
  if (limits.fixesPerMonth === 0) return false;
  if (limits.fixesPerMonth === -1) return true;
  const used = summary.fixesUsedThisMonth ?? 0;
  return used < limits.fixesPerMonth;
}

export function hasPriorityQueue(summary: SubscriptionSummary): boolean {
  return summary.limits.priorityQueue;
}

export function canAccessApi(summary: SubscriptionSummary): boolean {
  return summary.limits.apiAccess;
}

export async function incrementFixUsage(userId: string): Promise<void> {
  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId));

  if (!sub) return;

  await db
    .update(subscriptions)
    .set({
      fixesUsedThisMonth: sub.fixesUsedThisMonth + 1,
      updatedAt: new Date(),
    })
    .where(eq(subscriptions.userId, userId));
}

export async function resetMonthlyUsage(userId: string): Promise<void> {
  const now = new Date();
  const nextReset = new Date(now);
  nextReset.setMonth(nextReset.getMonth() + 1);

  await db
    .update(subscriptions)
    .set({
      fixesUsedThisMonth: 0,
      usageResetAt: nextReset,
      updatedAt: now,
    })
    .where(eq(subscriptions.userId, userId));
}
