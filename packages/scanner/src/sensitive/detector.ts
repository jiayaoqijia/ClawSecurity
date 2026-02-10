// Sensitive data detection engine

import type { PatternCategory, SensitivePattern } from "./patterns.js";
import { SENSITIVE_PATTERNS } from "./patterns.js";
import { redactMatch } from "./redactor.js";

export interface SensitiveDataMatch {
  patternId: string;
  patternName: string;
  severity: "critical" | "high" | "medium" | "low";
  confidence: number;
  category: PatternCategory;
  matchedText: string; // redacted
  startIndex: number;
  endIndex: number;
}

export interface DetectorOptions {
  categories?: PatternCategory[];
  minConfidence?: number;
}

const SEVERITY_ORDER: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

/**
 * Scan text for sensitive data patterns (secrets, keys, tokens, PII).
 * Returns matches sorted by severity (critical first), then confidence descending.
 */
export function detectSensitiveData(
  text: string,
  options?: DetectorOptions,
): SensitiveDataMatch[] {
  if (!text) return [];

  const minConfidence = options?.minConfidence ?? 0.5;
  const categoryFilter = options?.categories;

  // Filter patterns by category and confidence before scanning
  const patterns = SENSITIVE_PATTERNS.filter((p) => {
    if (p.confidence < minConfidence) return false;
    if (categoryFilter && categoryFilter.length > 0) {
      return categoryFilter.includes(p.category);
    }
    return true;
  });

  const matches: SensitiveDataMatch[] = [];

  for (const pattern of patterns) {
    collectMatches(text, pattern, matches);
  }

  // Sort: critical first, then by confidence descending
  matches.sort((a, b) => {
    const sevDiff = (SEVERITY_ORDER[a.severity] ?? 3) - (SEVERITY_ORDER[b.severity] ?? 3);
    if (sevDiff !== 0) return sevDiff;
    return b.confidence - a.confidence;
  });

  return matches;
}

function collectMatches(
  text: string,
  pattern: SensitivePattern,
  out: SensitiveDataMatch[],
): void {
  // Create a new regex with the global flag to iterate all matches
  const flags = pattern.regex.flags.includes("g")
    ? pattern.regex.flags
    : pattern.regex.flags + "g";
  const re = new RegExp(pattern.regex.source, flags);

  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const raw = match[0];
    out.push({
      patternId: pattern.id,
      patternName: pattern.name,
      severity: pattern.severity,
      confidence: pattern.confidence,
      category: pattern.category,
      matchedText: redactMatch(raw),
      startIndex: match.index,
      endIndex: match.index + raw.length,
    });
    // Avoid infinite loops on zero-length matches
    if (raw.length === 0) {
      re.lastIndex++;
    }
  }
}
