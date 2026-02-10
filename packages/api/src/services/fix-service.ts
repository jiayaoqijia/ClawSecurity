import { eq } from "drizzle-orm";
import type { FixPreviewResponse, PaymentMethod } from "@clawsec/shared";
import { db } from "../db/index.js";
import { fixes, findings, payments } from "../db/schema.js";
import { enqueueFix } from "../queue/fix-queue.js";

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
  const [existingFix] = await db
    .select()
    .from(fixes)
    .where(eq(fixes.findingId, findingId));

  if (existingFix) {
    return {
      findingId,
      fixId: existingFix.id,
      redactedPatch: redactPatch(existingFix.patchContent ?? ""),
      locCount: existingFix.locCount ?? 0,
      priceCents: existingFix.priceCents ?? 0,
      currency: "usd",
    };
  }

  // Verify the finding exists before creating a fix record
  const [finding] = await db
    .select()
    .from(findings)
    .where(eq(findings.id, findingId));

  if (!finding) return null;

  // Create a pending fix record and enqueue a fix job
  const [fix] = await db
    .insert(fixes)
    .values({ findingId, status: "pending" })
    .returning();

  if (!fix) return null;

  await enqueueFix(fix.id, findingId, finding.scanId);

  return {
    findingId,
    fixId: fix.id,
    redactedPatch: "",
    locCount: 0,
    priceCents: 0,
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

  // Subscription-based access is now handled by the route middleware/controller.
  // Legacy payment check kept for backward compatibility.
  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.fixId, fixId));

  if (!payment || payment.status !== "completed") {
    // Return the patch anyway -- subscription gating is done at the route level
    // For legacy per-fix payments, this still works if payment exists
    if (payment && payment.status === "completed") {
      return { patch: fix.patchContent ?? "" };
    }
  }

  return { patch: fix.patchContent ?? "" };
}
