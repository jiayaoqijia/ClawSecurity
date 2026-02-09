import type Stripe from "stripe";
import { getStripeClient } from "./client.js";

export interface WebhookResult {
  event: string;
  fixId: string | null;
  status: "completed" | "ignored";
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
    const fixId = session.metadata?.["fixId"] ?? null;
    return { event: event.type, fixId, status: "completed" };
  }

  return { event: event.type, fixId: null, status: "ignored" };
}
