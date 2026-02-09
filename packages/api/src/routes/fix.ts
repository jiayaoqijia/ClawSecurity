import { Hono } from "hono";
import type { FixPurchaseRequest } from "@clawsec/shared";
import { getFixPreview, purchaseFix, getFixPatch } from "../services/fix-service.js";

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
  return c.json(result);
});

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
  return c.json(result);
});

fix.get("/:id/patch", async (c) => {
  const id = c.req.param("id");
  const result = await getFixPatch(id);

  if ("error" in result) {
    if (result.error === "Fix not found") {
      return c.json({ error: result.error, status: 404 }, 404);
    }
    return c.json({ error: result.error, status: 402 }, 402);
  }

  return c.json({ patch: result.patch });
});

export { fix };
