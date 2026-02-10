// Text redaction utilities for sensitive data matches

import type { SensitiveDataMatch } from "./detector.js";

/**
 * Redact a single matched string.
 * Shows first 4 + "****" + last 4 characters.
 * If the string is shorter than 12 characters, fully mask it.
 */
export function redactMatch(text: string): string {
  if (text.length < 12) {
    return "*".repeat(text.length);
  }
  return text.slice(0, 4) + "****" + text.slice(-4);
}

/**
 * Replace all matched regions in the source text with [REDACTED:{patternName}] markers.
 * Processes matches from end to start so indices remain valid.
 */
export function redactText(
  text: string,
  matches: SensitiveDataMatch[],
): string {
  if (matches.length === 0) return text;

  // Sort matches by startIndex descending so we can replace from the end
  const sorted = [...matches].sort((a, b) => b.startIndex - a.startIndex);

  let result = text;
  for (const match of sorted) {
    const replacement = `[REDACTED:${match.patternName}]`;
    result =
      result.slice(0, match.startIndex) +
      replacement +
      result.slice(match.endIndex);
  }

  return result;
}
