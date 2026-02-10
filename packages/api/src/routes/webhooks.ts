import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { handleWebhook } from "@clawsec/payment";
import { db } from "../db/index.js";
import { payments } from "../db/schema.js";
import { handleSubscriptionWebhook } from "../services/subscription-service.js";

const webhooks = new Hono();

webhooks.post("/stripe", async (c) => {
  const signature = c.req.header("stripe-signature");
  if (!signature) {
    return c.json({ error: "Missing stripe-signature header" }, 400);
  }

  const body = await c.req.text();

  try {
    const result = handleWebhook(body, signature);

    // Handle subscription events
    if (result.type === "subscription") {
      await handleSubscriptionWebhook(result);
    }

    // Handle legacy per-fix payment events
    if (result.type === "payment" && result.fixId) {
      await db
        .update(payments)
        .set({ status: "completed" })
        .where(eq(payments.fixId, result.fixId));
    }

    return c.json({ received: true, event: result.event });
  } catch (err) {
    console.error("Webhook error:", err);
    return c.json({ error: "Webhook verification failed" }, 400);
  }
});

export { webhooks };
