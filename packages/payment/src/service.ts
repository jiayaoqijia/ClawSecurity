import type { PaymentMethod } from "@clawsec/shared";
import { generateId } from "@clawsec/shared";
import { createCheckoutSession } from "./stripe/checkout.js";
import { verifyPayment as verifyCryptoPayment, checkDeposit } from "./crypto/escrow.js";

export interface PaymentResult {
  paymentId: string;
  method: PaymentMethod;
  status: "pending" | "completed" | "failed";
  redirectUrl?: string;
  txHash?: string;
}

export interface CreatePaymentOptions {
  fixId: string;
  method: PaymentMethod;
  locCount: number;
  successUrl?: string;
  cancelUrl?: string;
  txHash?: string;
}

export async function createPayment(
  opts: CreatePaymentOptions,
): Promise<PaymentResult> {
  const paymentId = generateId();
  const priceCents = opts.locCount; // $0.01/LOC = 1 cent per LOC

  if (opts.method === "stripe") {
    const redirectUrl = await createCheckoutSession(
      opts.fixId,
      priceCents,
      opts.successUrl ?? "https://clawsecurity.com/fix/success",
      opts.cancelUrl ?? "https://clawsecurity.com/fix/cancel",
    );
    return {
      paymentId,
      method: "stripe",
      status: "pending",
      redirectUrl: redirectUrl ?? undefined,
    };
  }

  // Crypto: if txHash provided, verify immediately
  if (opts.txHash) {
    await verifyCryptoPayment(opts.txHash as `0x${string}`);
    const fixIdBytes = opts.fixId as `0x${string}`;
    const depositInfo = await checkDeposit(fixIdBytes);
    if (depositInfo.amount === 0n) {
      throw new Error("Escrow deposit not found for this fix");
    }
    return {
      paymentId,
      method: "crypto",
      status: "completed",
      txHash: opts.txHash,
    };
  }

  // Crypto without txHash: return pending
  return {
    paymentId,
    method: "crypto",
    status: "pending",
  };
}

export async function verifyPayment(
  paymentId: string,
  method: PaymentMethod,
  txHash?: string,
): Promise<PaymentResult> {
  if (method === "stripe") {
    // Stripe verification happens via webhooks; this is a status check
    return { paymentId, method: "stripe", status: "pending" };
  }

  if (!txHash) {
    return { paymentId, method: "crypto", status: "pending" };
  }

  try {
    await verifyCryptoPayment(txHash as `0x${string}`);
    return { paymentId, method: "crypto", status: "completed", txHash };
  } catch {
    return { paymentId, method: "crypto", status: "failed", txHash };
  }
}
