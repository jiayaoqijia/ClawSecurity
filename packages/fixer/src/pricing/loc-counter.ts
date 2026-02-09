import { countMeaningfulLoc } from "@clawsec/shared";

export interface PriceQuote {
  locCount: number;
  priceCents: number;
  currency: "usd";
}

/** Default rate: 1 cent per meaningful line of code. */
const DEFAULT_RATE_CENTS = 1;

/**
 * Calculate the price for a patch based on meaningful lines of code.
 *
 * Uses the shared LOC counter which excludes blank lines, comments,
 * import statements, and diff headers.
 */
export function calculatePrice(
  locCount: number,
  ratePerLoc: number = DEFAULT_RATE_CENTS,
): PriceQuote {
  return {
    locCount,
    priceCents: locCount * ratePerLoc,
    currency: "usd",
  };
}

/**
 * Count meaningful LOC from a unified diff and calculate a price quote.
 */
export function quoteFromDiff(
  unifiedDiff: string,
  ratePerLoc: number = DEFAULT_RATE_CENTS,
): PriceQuote {
  const locCount = countMeaningfulLoc(unifiedDiff);
  return calculatePrice(locCount, ratePerLoc);
}

// Re-export the shared LOC counter for convenience
export { countMeaningfulLoc };
