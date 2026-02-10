import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Command } from "commander";
import { generatePatch } from "@clawsec/fixer";
import type { Finding, SubscriptionTier } from "@clawsec/shared";
import { generateId } from "@clawsec/shared";

export interface SubscriptionCheckResult {
  tier: SubscriptionTier;
  fixesUsedThisMonth: number;
  fixesRemaining: number;
}

/**
 * Check subscription status before applying a fix.
 * Returns null if the fix should proceed, or an error message string otherwise.
 */
export function checkSubscriptionGate(
  sub: SubscriptionCheckResult,
): string | null {
  if (sub.tier === "free") {
    return "Subscription required. Upgrade at https://clawsec.dev/pricing";
  }
  if (sub.tier === "pro" && sub.fixesRemaining <= 0) {
    return `Fix limit reached (${sub.fixesUsedThisMonth}/${sub.fixesUsedThisMonth} this month). Upgrade to Enterprise for unlimited.`;
  }
  return null;
}

/**
 * Format the post-fix usage message.
 */
export function formatFixUsage(sub: SubscriptionCheckResult): string {
  if (sub.tier === "enterprise") {
    return "Fix applied. Unlimited fixes remaining.";
  }
  const remaining = sub.fixesRemaining - 1;
  const total = sub.fixesUsedThisMonth + sub.fixesRemaining;
  return `Fix applied. ${remaining}/${total} fixes remaining this month.`;
}

/**
 * Build a mock Finding from a rule ID and file path.
 * The CLI creates a minimal finding so `generatePatch()` can match fixers.
 */
function mockFinding(ruleId: string, filePath: string): Finding {
  return {
    id: generateId(),
    scanId: "",
    engine: "cli",
    ruleId,
    severity: "high",
    filePath,
    lineNumber: 1,
    title: ruleId,
    description: `CLI-generated finding for rule ${ruleId}`,
    fixAvailable: true,
    estimatedLoc: 0,
  };
}

export function registerFixCommand(program: Command): void {
  program
    .command("fix")
    .description("Generate a security fix for a file")
    .argument("<path>", "Path to the source file to fix")
    .requiredOption("--finding <ruleId>", "Rule ID to generate a fix for")
    .option("--apply", "Apply the fix directly to the file")
    .option("--output <file>", "Save the patch to a file")
    .option("--subscription <json>", "Subscription status JSON for gating")
    .action(
      async (
        targetPath: string,
        opts: {
          finding: string;
          apply?: boolean;
          output?: string;
          subscription?: string;
        },
      ) => {
        // Check subscription gating when subscription data is provided
        let subCheck: SubscriptionCheckResult | null = null;
        if (opts.subscription) {
          try {
            subCheck = JSON.parse(opts.subscription) as SubscriptionCheckResult;
            const gateMsg = checkSubscriptionGate(subCheck);
            if (gateMsg) {
              console.log(gateMsg);
              return;
            }
          } catch {
            // Ignore invalid JSON, proceed without gating
          }
        }
        const absPath = resolve(targetPath);
        const sourceCode = await readFile(absPath, "utf-8");
        const finding = mockFinding(opts.finding, targetPath);

        const result = await generatePatch(finding, sourceCode, targetPath);

        console.log(`Confidence: ${result.confidence}`);
        console.log(`Description: ${result.description}`);
        console.log();

        if (result.confidence === "low" && result.patch.indexOf("---") === -1) {
          console.log("No automatic fix available for this rule.");
          return;
        }

        if (opts.output) {
          const outPath = resolve(opts.output);
          await writeFile(outPath, result.patch, "utf-8");
          console.log(`Patch saved to ${outPath}`);
        } else {
          console.log(result.patch);
        }

        if (opts.apply) {
          // Extract fixed code from the patch by applying to source
          // The patch is a unified diff; for --apply we re-run the fixer
          // and write the result directly.
          const patchResult = await generatePatch(finding, sourceCode, targetPath);
          // Parse the fixed content from the patch
          const fixedCode = applyPatchToSource(sourceCode, patchResult.patch);
          if (fixedCode !== sourceCode) {
            await writeFile(absPath, fixedCode, "utf-8");
            console.log(`Fix applied to ${absPath}`);
            if (subCheck) {
              console.log(formatFixUsage(subCheck));
            }
          } else {
            console.log("No changes to apply.");
          }
        }
      },
    );
}

/**
 * Extract the "b" side of a unified diff and reconstruct the fixed file.
 * This is a simple parser for unified diffs produced by createTwoFilesPatch.
 */
function applyPatchToSource(original: string, patch: string): string {
  const lines = patch.split("\n");
  const originalLines = original.split("\n");
  const result: string[] = [];
  let origIdx = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    // Parse @@ -origStart,origCount +newStart,newCount @@
    const hunkMatch = line.match(/^@@ -(\d+),(\d+) \+\d+,\d+ @@/);
    if (!hunkMatch) continue;

    const hunkStart = parseInt(hunkMatch[1]!, 10) - 1;
    // hunkMatch[2] is the old line count, consumed implicitly by walking diff lines

    // Copy lines before this hunk
    while (origIdx < hunkStart) {
      result.push(originalLines[origIdx]!);
      origIdx++;
    }

    // Process hunk lines
    for (let j = i + 1; j < lines.length; j++) {
      const hunkLine = lines[j]!;
      if (hunkLine.startsWith("@@") || hunkLine.startsWith("diff ") || hunkLine.startsWith("---") || hunkLine.startsWith("+++")) {
        i = j - 1;
        break;
      }
      if (hunkLine.startsWith("-")) {
        // Removed from original - skip in output
        origIdx++;
      } else if (hunkLine.startsWith("+")) {
        // Added in fix
        result.push(hunkLine.slice(1));
      } else if (hunkLine.startsWith(" ")) {
        // Context line
        result.push(hunkLine.slice(1));
        origIdx++;
      } else if (hunkLine === "\\ No newline at end of file") {
        // Ignore
      } else {
        // End of diff
        i = j - 1;
        break;
      }
      if (j === lines.length - 1) {
        i = j;
      }
    }
  }

  // Copy remaining lines
  while (origIdx < originalLines.length) {
    result.push(originalLines[origIdx]!);
    origIdx++;
  }

  return result.join("\n");
}
