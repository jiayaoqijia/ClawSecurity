import Stripe from "stripe";

function getStripeKey(): string {
  const key = process.env["STRIPE_SECRET_KEY"];
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY environment variable is required");
  }
  return key;
}

let _client: Stripe | undefined;

export function getStripeClient(): Stripe {
  if (!_client) {
    _client = new Stripe(getStripeKey());
  }
  return _client;
}
