import type { SeverityLevel } from "../types/scanner.js";

export const SEVERITY_ORDER: Record<SeverityLevel, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

/**
 * Compare two severity levels for sorting.
 * Returns a positive number if `a` is more severe than `b`,
 * a negative number if less severe, or 0 if equal.
 */
export function compareSeverity(a: SeverityLevel, b: SeverityLevel): number {
  return SEVERITY_ORDER[a] - SEVERITY_ORDER[b];
}
