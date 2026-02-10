import type { SubscriptionTier } from "@clawsec/shared";
import { PLANS } from "@clawsec/shared";
import { getStripeClient } from "./client.js";

export async function createStripeCustomer(email: string, userId: string) {
  const stripe = getStripeClient();
  const customer = await stripe.customers.create({
    email,
    metadata: { userId },
  });
  return customer;
}

export async function createSubscriptionCheckout(
  customerId: string,
  tier: SubscriptionTier,
  successUrl: string,
  cancelUrl: string,
) {
  const plan = PLANS[tier];
  if (!plan.stripePriceId) {
    throw new Error(`No Stripe price configured for tier: ${tier}`);
  }

  const stripe = getStripeClient();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: [{ price: plan.stripePriceId, quantity: 1 }],
    success_url: successUrl,
    cancel_url: cancelUrl,
    metadata: { tier },
  });
  return session.url;
}

export async function cancelSubscription(stripeSubscriptionId: string) {
  const stripe = getStripeClient();
  const subscription = await stripe.subscriptions.update(
    stripeSubscriptionId,
    { cancel_at_period_end: true },
  );
  return subscription;
}

export async function reactivateSubscription(stripeSubscriptionId: string) {
  const stripe = getStripeClient();
  const subscription = await stripe.subscriptions.update(
    stripeSubscriptionId,
    { cancel_at_period_end: false },
  );
  return subscription;
}

export async function changeSubscriptionTier(
  stripeSubscriptionId: string,
  newTier: SubscriptionTier,
) {
  const plan = PLANS[newTier];
  if (!plan.stripePriceId) {
    throw new Error(`No Stripe price configured for tier: ${newTier}`);
  }

  const stripe = getStripeClient();
  const subscription = await stripe.subscriptions.retrieve(
    stripeSubscriptionId,
  );
  const itemId = subscription.items.data[0]?.id;
  if (!itemId) {
    throw new Error("Subscription has no items");
  }

  const updated = await stripe.subscriptions.update(stripeSubscriptionId, {
    items: [{ id: itemId, price: plan.stripePriceId }],
    metadata: { tier: newTier },
  });
  return updated;
}
