/**
 * Redact a unified diff so that the fix details are hidden.
 *
 * Preserves:
 * - File headers (--- / +++)
 * - Hunk headers (@@)
 * - Context lines (space prefix)
 * - Removed lines (- prefix, shows what's wrong)
 *
 * Replaces:
 * - Added lines (+ prefix) with a placeholder message
 */
export function redactPatch(fullPatch: string): string {
  const lines = fullPatch.split("\n");
  const redacted: string[] = [];

  for (const line of lines) {
    if (line.startsWith("+++") || line.startsWith("---")) {
      // File headers - keep
      redacted.push(line);
    } else if (line.startsWith("@@")) {
      // Hunk headers - keep
      redacted.push(line);
    } else if (line.startsWith("+")) {
      // Added lines - redact
      redacted.push("+  // [Fix available - pay to unlock]");
    } else if (line.startsWith("-")) {
      // Removed lines - keep (shows what's wrong)
      redacted.push(line);
    } else {
      // Context lines (space prefix) and other lines - keep
      redacted.push(line);
    }
  }

  return redacted.join("\n");
}
