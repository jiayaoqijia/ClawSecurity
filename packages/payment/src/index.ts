// @clawsec/payment - Payment processing

// Service
export { createPayment, verifyPayment } from "./service.js";
export type { PaymentResult, CreatePaymentOptions } from "./service.js";

// Stripe
export { getStripeClient } from "./stripe/client.js";
export { createLocMeter, reportUsage } from "./stripe/meters.js";
export { createCheckoutSession } from "./stripe/checkout.js";
export { handleWebhook } from "./stripe/webhooks.js";
export type { WebhookResult } from "./stripe/webhooks.js";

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
  PRICE_PER_LOC_USDC,
} from "./crypto/constants.js";
