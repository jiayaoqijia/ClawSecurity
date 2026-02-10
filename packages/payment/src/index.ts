// @clawsec/payment - Payment processing

// Service
export { createPayment, verifyPayment, createSubscription, verifySubscription } from "./service.js";
export type { PaymentResult, CreatePaymentOptions, SubscriptionCheckoutResult } from "./service.js";

// Stripe
export { getStripeClient } from "./stripe/client.js";
export { createLocMeter, reportUsage } from "./stripe/meters.js";
export { createCheckoutSession } from "./stripe/checkout.js";
export { handleWebhook } from "./stripe/webhooks.js";
export type { WebhookResult } from "./stripe/webhooks.js";
export {
  createStripeCustomer,
  createSubscriptionCheckout,
  cancelSubscription as cancelStripeSubscription,
  reactivateSubscription as reactivateStripeSubscription,
  changeSubscriptionTier as changeStripeSubscriptionTier,
} from "./stripe/subscription.js";

// Crypto
export { getCryptoClient } from "./crypto/client.js";
export {
  getEscrowContract,
  checkDeposit,
  verifyPayment as verifyCryptoPayment,
  escrowAbi,
} from "./crypto/escrow.js";
export {
  USDC_ADDRESS,
  ESCROW_ADDRESS,
  SUBSCRIPTION_ADDRESS,
  PRICE_PER_LOC_USDC,
  SUBSCRIPTION_PRICES_USDC,
} from "./crypto/constants.js";
export {
  checkSubscription,
  verifySubscriptionPayment,
  clawSubscriptionAbi,
} from "./crypto/subscription-escrow.js";
