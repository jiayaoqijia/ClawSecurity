/** Patterns for lines that should not count as meaningful LOC. */
const SKIP_PATTERNS = [
  /^\s*$/, // blank lines
  /^\s*\/\//, // single-line comments
  /^\s*\/\*/, // block comment openers
  /^\s*\*/, // block comment continuations
  /^\s*#/, // hash comments (Python, shell, etc.)
  /^\s*import\s/, // import statements
  /^\s*from\s.*\simport\s/, // Python from-imports
];

/**
 * Count meaningful lines of code in a unified diff.
 *
 * Only added lines (starting with "+") are considered, excluding diff
 * headers ("+++"). Lines matching common non-logic patterns (blank,
 * comment-only, import-only) are skipped.
 */
export function countMeaningfulLoc(unifiedDiff: string): number {
  let count = 0;

  for (const line of unifiedDiff.split("\n")) {
    // Only count added lines, skip the +++ header
    if (!line.startsWith("+") || line.startsWith("+++")) {
      continue;
    }

    // Strip the leading "+" to get actual source content
    const content = line.slice(1);

    const skip = SKIP_PATTERNS.some((pattern) => pattern.test(content));
    if (!skip) {
      count++;
    }
  }

  return count;
}
