import type Stripe from "stripe";
import type { SubscriptionTier, SubscriptionStatus } from "@clawsec/shared";
import { getPlanByStripePriceId } from "@clawsec/shared";
import { getStripeClient } from "./client.js";

export interface WebhookResult {
  event: string;
  type: "subscription" | "payment" | "ignored";
  fixId?: string;
  subscriptionId?: string;
  customerId?: string;
  tier?: SubscriptionTier;
  status?: SubscriptionStatus;
  periodEnd?: string;
}

export function handleWebhook(
  body: string | Buffer,
  signature: string,
): WebhookResult {
  const stripe = getStripeClient();
  const secret = process.env["STRIPE_WEBHOOK_SECRET"];
  if (!secret) {
    throw new Error("STRIPE_WEBHOOK_SECRET environment variable is required");
  }

  const event = stripe.webhooks.constructEvent(body, signature, secret);

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const fixId = session.metadata?.["fixId"] ?? undefined;
    // If this checkout has a subscription, it's a subscription checkout
    if (session.subscription) {
      return {
        event: event.type,
        type: "subscription",
        subscriptionId: typeof session.subscription === "string"
          ? session.subscription
          : session.subscription.id,
        customerId: typeof session.customer === "string"
          ? session.customer
          : session.customer?.id,
        tier: (session.metadata?.["tier"] as SubscriptionTier) ?? undefined,
      };
    }
    return { event: event.type, type: "payment", fixId };
  }

  if (event.type === "customer.subscription.created") {
    const sub = event.data.object as Stripe.Subscription;
    const priceId = sub.items.data[0]?.price?.id;
    const plan = priceId ? getPlanByStripePriceId(priceId) : undefined;
    return {
      event: event.type,
      type: "subscription",
      subscriptionId: sub.id,
      customerId: typeof sub.customer === "string"
        ? sub.customer
        : sub.customer.id,
      tier: plan?.tier,
      status: "active",
      periodEnd: new Date((sub.current_period_end ?? 0) * 1000).toISOString(),
    };
  }

  if (event.type === "customer.subscription.updated") {
    const sub = event.data.object as Stripe.Subscription;
    const priceId = sub.items.data[0]?.price?.id;
    const plan = priceId ? getPlanByStripePriceId(priceId) : undefined;
    const mappedStatus = mapStripeStatus(sub.status);
    return {
      event: event.type,
      type: "subscription",
      subscriptionId: sub.id,
      customerId: typeof sub.customer === "string"
        ? sub.customer
        : sub.customer.id,
      tier: plan?.tier,
      status: mappedStatus,
      periodEnd: new Date((sub.current_period_end ?? 0) * 1000).toISOString(),
    };
  }

  if (event.type === "customer.subscription.deleted") {
    const sub = event.data.object as Stripe.Subscription;
    return {
      event: event.type,
      type: "subscription",
      subscriptionId: sub.id,
      customerId: typeof sub.customer === "string"
        ? sub.customer
        : sub.customer.id,
      status: "canceled",
    };
  }

  if (event.type === "invoice.payment_succeeded") {
    const invoice = event.data.object as Stripe.Invoice;
    const subId = typeof invoice.subscription === "string"
      ? invoice.subscription
      : invoice.subscription?.id;
    return {
      event: event.type,
      type: "subscription",
      subscriptionId: subId ?? undefined,
      customerId: typeof invoice.customer === "string"
        ? invoice.customer
        : invoice.customer?.id,
      periodEnd: invoice.lines?.data[0]?.period?.end
        ? new Date(invoice.lines.data[0].period.end * 1000).toISOString()
        : undefined,
    };
  }

  if (event.type === "invoice.payment_failed") {
    const invoice = event.data.object as Stripe.Invoice;
    const subId = typeof invoice.subscription === "string"
      ? invoice.subscription
      : invoice.subscription?.id;
    return {
      event: event.type,
      type: "subscription",
      subscriptionId: subId ?? undefined,
      customerId: typeof invoice.customer === "string"
        ? invoice.customer
        : invoice.customer?.id,
      status: "past_due",
    };
  }

  return { event: event.type, type: "ignored" };
}

function mapStripeStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
  switch (status) {
    case "active": return "active";
    case "trialing": return "trialing";
    case "past_due": return "past_due";
    case "canceled": return "canceled";
    case "incomplete": return "incomplete";
    case "incomplete_expired": return "expired";
    case "unpaid": return "past_due";
    case "paused": return "active";
    default: return "active";
  }
}
