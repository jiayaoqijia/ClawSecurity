import type { PaymentMethod, SubscriptionTier } from "@clawsec/shared";
import { generateId } from "@clawsec/shared";
import { createCheckoutSession } from "./stripe/checkout.js";
import { createStripeCustomer, createSubscriptionCheckout } from "./stripe/subscription.js";
import { verifyPayment as verifyCryptoPayment, checkDeposit } from "./crypto/escrow.js";
import { checkSubscription, verifySubscriptionPayment } from "./crypto/subscription-escrow.js";
import { SUBSCRIPTION_PRICES_USDC, SUBSCRIPTION_ADDRESS } from "./crypto/constants.js";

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

/** @deprecated Use createSubscription() for new subscription-based billing. */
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

// --- Subscription methods ---

export interface SubscriptionCheckoutResult {
  method: "stripe" | "crypto";
  redirectUrl?: string;
  contractAddress?: string;
  priceUsdc?: bigint;
}

export async function createSubscription(
  tier: SubscriptionTier,
  method: "stripe" | "crypto",
  opts?: {
    email?: string;
    userId?: string;
    stripeCustomerId?: string;
    successUrl?: string;
    cancelUrl?: string;
  },
): Promise<SubscriptionCheckoutResult> {
  if (method === "stripe") {
    let customerId = opts?.stripeCustomerId;
    if (!customerId && opts?.email && opts?.userId) {
      const customer = await createStripeCustomer(opts.email, opts.userId);
      customerId = customer.id;
    }
    if (!customerId) {
      throw new Error("Stripe customer ID or email+userId required");
    }
    const redirectUrl = await createSubscriptionCheckout(
      customerId,
      tier,
      opts?.successUrl ?? "https://clawsecurity.com/subscription/success",
      opts?.cancelUrl ?? "https://clawsecurity.com/subscription/cancel",
    );
    return { method: "stripe", redirectUrl: redirectUrl ?? undefined };
  }

  // Crypto: return contract info for client-side USDC payment
  return {
    method: "crypto",
    contractAddress: SUBSCRIPTION_ADDRESS,
    priceUsdc: SUBSCRIPTION_PRICES_USDC[tier],
  };
}

export async function verifySubscription(
  userId: string,
  method: "stripe" | "crypto",
  txHash?: string,
) {
  if (method === "stripe") {
    // Stripe subscription verification happens via webhooks
    return { verified: false, reason: "pending_webhook" as const };
  }

  if (txHash) {
    await verifySubscriptionPayment(txHash as `0x${string}`);
  }

  const sub = await checkSubscription(userId);
  if (!sub.active) {
    return { verified: false, reason: "not_active" as const };
  }
  return {
    verified: true,
    paidUntil: Number(sub.paidUntil),
    monthlyAmount: sub.monthlyAmount,
  };
}
