import { eq } from "drizzle-orm";
import type { FixPreviewResponse, PaymentMethod } from "@clawsec/shared";
import { db } from "../db/index.js";
import { fixes, payments } from "../db/schema.js";

/** Redact the middle portion of a patch to create a preview */
function redactPatch(patch: string): string {
  const lines = patch.split("\n");
  if (lines.length <= 6) return lines.map(() => "@@@ REDACTED @@@").join("\n");
  // Show first 3 and last 3 lines, redact the rest
  const head = lines.slice(0, 3);
  const tail = lines.slice(-3);
  const redacted = Array(lines.length - 6).fill("@@@ REDACTED @@@") as string[];
  return [...head, ...redacted, ...tail].join("\n");
}

export async function getFixPreview(findingId: string): Promise<(FixPreviewResponse & { fixId: string }) | null> {
  const [fix] = await db
    .select()
    .from(fixes)
    .where(eq(fixes.findingId, findingId));

  if (!fix) return null;

  return {
    findingId,
    fixId: fix.id,
    redactedPatch: redactPatch(fix.patchContent ?? ""),
    locCount: fix.locCount ?? 0,
    priceCents: fix.priceCents ?? 0,
    currency: "usd",
  };
}

export async function purchaseFix(
  fixId: string,
  paymentMethod: PaymentMethod,
) {
  const [fix] = await db
    .select()
    .from(fixes)
    .where(eq(fixes.id, fixId));

  if (!fix) return null;

  const [payment] = await db
    .insert(payments)
    .values({
      fixId,
      method: paymentMethod,
      amountCents: fix.priceCents ?? 0,
      currency: "usd",
      status: "pending",
    })
    .returning();

  if (!payment) throw new Error("Failed to create payment");

  return {
    paymentId: payment.id,
    fixId,
    amountCents: payment.amountCents,
    currency: payment.currency,
    method: paymentMethod,
    status: payment.status,
  };
}

export async function getFixPatch(fixId: string) {
  const [fix] = await db
    .select()
    .from(fixes)
    .where(eq(fixes.id, fixId));

  if (!fix) return { error: "Fix not found" as const };

  // Check if payment is completed
  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.fixId, fixId));

  if (!payment || payment.status !== "completed") {
    return { error: "Payment required" as const };
  }

  return { patch: fix.patchContent ?? "" };
}
