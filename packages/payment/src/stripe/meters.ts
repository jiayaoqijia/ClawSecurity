import { getStripeClient } from "./client.js";

const METER_NAME = "lines_of_code_fixed";

export async function createLocMeter() {
  const stripe = getStripeClient();
  const existing = await stripe.billing.meters.list({ limit: 100 });
  const found = existing.data.find((m) => m.display_name === METER_NAME);
  if (found) return found;

  return stripe.billing.meters.create({
    display_name: METER_NAME,
    event_name: METER_NAME,
    default_aggregation: { formula: "sum" },
  });
}

export async function reportUsage(customerId: string, locCount: number) {
  const stripe = getStripeClient();
  return stripe.billing.meterEvents.create({
    event_name: METER_NAME,
    payload: {
      stripe_customer_id: customerId,
      value: String(locCount),
    },
  });
}
