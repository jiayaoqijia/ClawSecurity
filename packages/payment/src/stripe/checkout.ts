import { getStripeClient } from "./client.js";

export async function createCheckoutSession(
  fixId: string,
  priceCents: number,
  successUrl: string,
  cancelUrl: string,
) {
  const stripe = getStripeClient();
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    metadata: { fixId },
    line_items: [
      {
        price_data: {
          currency: "usd",
          unit_amount: priceCents,
          product_data: {
            name: `Security Fix: ${fixId}`,
            description: "ClawSecurity automated vulnerability remediation",
          },
        },
        quantity: 1,
      },
    ],
    success_url: successUrl,
    cancel_url: cancelUrl,
  });
  return session.url;
}
