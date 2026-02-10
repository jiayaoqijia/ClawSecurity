import type { Context, Next } from "hono";
import {
  getSubscriptionSummary,
  getUsageSummary,
  canAccessFixes,
  canAccessApi,
} from "../services/subscription-service.js";

export async function requireSubscription(c: Context, next: Next) {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const summary = await getSubscriptionSummary(user.id);
  const usage = await getUsageSummary(user.id);

  if (!canAccessFixes({ ...summary, fixesUsedThisMonth: usage.fixesUsedThisMonth })) {
    return c.json(
      {
        error: "Subscription required",
        upgradeUrl: "/pricing",
        tier: summary.tier,
        fixesRemaining: usage.fixesRemaining,
        status: 403,
      },
      403,
    );
  }

  return next();
}

export async function requireEnterprise(c: Context, next: Next) {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const summary = await getSubscriptionSummary(user.id);

  if (!canAccessApi(summary)) {
    return c.json(
      {
        error: "Enterprise subscription required",
        upgradeUrl: "/pricing",
        tier: summary.tier,
        status: 403,
      },
      403,
    );
  }

  return next();
}
