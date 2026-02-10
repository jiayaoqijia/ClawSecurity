import { Hono } from "hono";
import type { FixPurchaseRequest } from "@clawsec/shared";
import { createCheckoutSession } from "@clawsec/payment";
import { getFixPreview, purchaseFix, getFixPatch } from "../services/fix-service.js";
import { logAuditAction } from "../services/audit-service.js";
import { createChildLogger } from "../observability/logger.js";
import {
  getSubscriptionSummary,
  getUsageSummary,
  canAccessFixes,
  incrementFixUsage,
} from "../services/subscription-service.js";

const log = createChildLogger("fix");

const fix = new Hono();

fix.post("/preview", async (c) => {
  const body = await c.req.json<{ findingId?: string }>();
  if (!body.findingId || typeof body.findingId !== "string") {
    return c.json({ error: "findingId is required", status: 400 }, 400);
  }

  const result = await getFixPreview(body.findingId);
  if (!result) {
    return c.json({ error: "Fix not found for this finding", status: 404 }, 404);
  }

  logAuditAction({
    action: "fix.previewed",
    resource: "fix",
    resourceId: result.fixId,
    details: { findingId: body.findingId },
    ipAddress: c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? c.req.header("x-real-ip") ?? null,
    userAgent: c.req.header("user-agent") ?? null,
  });

  return c.json(result);
});

/** @deprecated Use subscription-based access instead */
fix.post("/purchase", async (c) => {
  const body = await c.req.json<Partial<FixPurchaseRequest> & { fixId?: string }>();
  if (!body.fixId || typeof body.fixId !== "string") {
    return c.json({ error: "fixId is required", status: 400 }, 400);
  }
  if (body.paymentMethod !== "stripe" && body.paymentMethod !== "crypto") {
    return c.json({ error: "paymentMethod must be 'stripe' or 'crypto'", status: 400 }, 400);
  }

  const result = await purchaseFix(body.fixId, body.paymentMethod);
  if (!result) {
    return c.json({ error: "Fix not found", status: 404 }, 404);
  }

  logAuditAction({
    action: "fix.purchased",
    resource: "fix",
    resourceId: body.fixId,
    details: { paymentMethod: body.paymentMethod, paymentId: result.paymentId },
    ipAddress: c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? c.req.header("x-real-ip") ?? null,
    userAgent: c.req.header("user-agent") ?? null,
  });

  return c.json(result);
});

/** @deprecated Use subscription-based access instead */
fix.post("/checkout", async (c) => {
  const body = await c.req.json<{ fixId?: string; priceCents?: number }>();
  if (!body.fixId || typeof body.fixId !== "string") {
    return c.json({ error: "fixId is required", status: 400 }, 400);
  }
  if (typeof body.priceCents !== "number" || body.priceCents <= 0) {
    return c.json({ error: "priceCents must be a positive number", status: 400 }, 400);
  }

  const origin = c.req.header("origin") ?? "http://localhost:3000";
  const successUrl = `${origin}/fix/${encodeURIComponent(body.fixId)}/success`;
  const cancelUrl = `${origin}/fix/${encodeURIComponent(body.fixId)}/cancel`;

  try {
    const sessionUrl = await createCheckoutSession(
      body.fixId,
      body.priceCents,
      successUrl,
      cancelUrl,
    );
    if (!sessionUrl) {
      return c.json({ error: "Failed to create checkout session", status: 500 }, 500);
    }
    return c.json({ url: sessionUrl });
  } catch (err) {
    log.error({ err, fixId: body.fixId }, "Checkout session error");
    return c.json({ error: "Failed to create checkout session", status: 500 }, 500);
  }
});

fix.get("/:id/patch", async (c) => {
  const id = c.req.param("id");
  const user = c.get("user");

  // Check subscription access
  if (user) {
    const summary = await getSubscriptionSummary(user.id);
    const usage = await getUsageSummary(user.id);
    if (!canAccessFixes({ ...summary, fixesUsedThisMonth: usage.fixesUsedThisMonth })) {
      return c.json(
        { error: "Subscription required", upgradeUrl: "/pricing", status: 403 },
        403,
      );
    }
  }

  const result = await getFixPatch(id);

  if ("error" in result) {
    if (result.error === "Fix not found") {
      return c.json({ error: result.error, status: 404 }, 404);
    }
    return c.json({ error: result.error, status: 402 }, 402);
  }

  // Increment usage on successful patch download
  if (user) {
    await incrementFixUsage(user.id);
  }

  logAuditAction({
    action: "fix.downloaded",
    resource: "fix",
    resourceId: id,
    ipAddress: c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? c.req.header("x-real-ip") ?? null,
    userAgent: c.req.header("user-agent") ?? null,
  });

  return c.json({ patch: result.patch });
});

export { fix };
