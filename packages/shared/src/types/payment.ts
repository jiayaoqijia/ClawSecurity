export type PaymentMethod = "stripe" | "crypto";

export type PaymentStatus = "pending" | "completed" | "failed" | "refunded";

export interface PriceQuote {
  fixId: string;
  locCount: number;
  priceCents: number;
  currency: string;
}
