import { Hono } from "hono";
import type { SubscriptionTier, SubscriptionPaymentMethod } from "@clawsec/shared";
import { PLANS } from "@clawsec/shared";
import { SUBSCRIPTION_ADDRESS, SUBSCRIPTION_PRICES_USDC } from "@clawsec/payment";
import {
  getSubscription,
  getUsageSummary,
  startSubscription,
  cancelSubscription,
  reactivateSubscription,
  changeSubscriptionTier,
} from "../services/subscription-service.js";

const subscription = new Hono();

// GET /api/v1/subscription - Get current subscription + usage
subscription.get("/", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const sub = await getSubscription(user.id);
  const usage = await getUsageSummary(user.id);

  return c.json({ subscription: sub, usage });
});

// POST /api/v1/subscription/checkout - Start Stripe subscription checkout
subscription.post("/checkout", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const body = await c.req.json<{
    tier?: string;
    successUrl?: string;
    cancelUrl?: string;
  }>();

  if (!body.tier || !["pro", "enterprise"].includes(body.tier)) {
    return c.json({ error: "tier must be 'pro' or 'enterprise'", status: 400 }, 400);
  }

  const plan = PLANS[body.tier as SubscriptionTier];
  if (plan.comingSoon) {
    return c.json({ error: `${plan.name} plan is coming soon`, status: 400 }, 400);
  }

  const result = await startSubscription(
    user.id,
    body.tier as SubscriptionTier,
    "stripe" as SubscriptionPaymentMethod,
    { successUrl: body.successUrl, cancelUrl: body.cancelUrl },
  );

  return c.json({ url: result.redirectUrl });
});

// POST /api/v1/subscription/crypto - Get crypto subscription info
subscription.post("/crypto", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const body = await c.req.json<{ tier?: string }>();
  if (!body.tier || !["pro", "enterprise"].includes(body.tier)) {
    return c.json({ error: "tier must be 'pro' or 'enterprise'", status: 400 }, 400);
  }

  const cryptoPlan = PLANS[body.tier as SubscriptionTier];
  if (cryptoPlan.comingSoon) {
    return c.json({ error: `${cryptoPlan.name} plan is coming soon`, status: 400 }, 400);
  }

  const tier = body.tier as SubscriptionTier;
  return c.json({
    contractAddress: SUBSCRIPTION_ADDRESS,
    priceUsdc: SUBSCRIPTION_PRICES_USDC[tier].toString(),
    tier,
  });
});

// POST /api/v1/subscription/cancel - Cancel at period end
subscription.post("/cancel", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  try {
    await cancelSubscription(user.id);
    return c.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Cancel failed";
    return c.json({ error: message, status: 400 }, 400);
  }
});

// POST /api/v1/subscription/reactivate - Undo cancel
subscription.post("/reactivate", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  try {
    await reactivateSubscription(user.id);
    return c.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Reactivation failed";
    return c.json({ error: message, status: 400 }, 400);
  }
});

// POST /api/v1/subscription/change - Change tier
subscription.post("/change", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const body = await c.req.json<{ tier?: string }>();
  if (!body.tier || !["free", "pro", "enterprise"].includes(body.tier)) {
    return c.json({ error: "tier must be 'free', 'pro', or 'enterprise'", status: 400 }, 400);
  }

  const changePlan = PLANS[body.tier as SubscriptionTier];
  if (changePlan.comingSoon) {
    return c.json({ error: `${changePlan.name} plan is coming soon`, status: 400 }, 400);
  }

  try {
    await changeSubscriptionTier(user.id, body.tier as SubscriptionTier);
    return c.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Tier change failed";
    return c.json({ error: message, status: 400 }, 400);
  }
});

// GET /api/v1/plans - Public (no auth). Returns all plan definitions
const plans = new Hono();
plans.get("/", (c) => {
  const allPlans = Object.values(PLANS).map((p) => ({
    tier: p.tier,
    name: p.name,
    priceMonthlyUsd: p.priceMonthlyUsd / 100,
    features: p.features,
    limits: p.limits,
    comingSoon: p.comingSoon ?? false,
  }));
  return c.json(allPlans);
});

export { subscription, plans };
