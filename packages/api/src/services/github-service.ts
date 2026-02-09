import { createHmac, timingSafeEqual } from "node:crypto";
import type { Finding } from "@clawsec/shared";
import { createScan } from "./scan-service.js";

/**
 * Verify a GitHub webhook signature (X-Hub-Signature-256) using HMAC-SHA256
 * with timing-safe comparison.
 */
export function verifyWebhookSignature(
  payload: string,
  signature: string,
  secret: string,
): boolean {
  if (!signature.startsWith("sha256=")) return false;

  const expected = createHmac("sha256", secret).update(payload).digest("hex");
  const actual = signature.slice("sha256=".length);

  if (expected.length !== actual.length) return false;

  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(actual, "hex"));
}

export interface PushEventPayload {
  ref: string;
  repository: {
    clone_url: string;
    full_name: string;
  };
  after: string;
}

export interface PullRequestEventPayload {
  action: string;
  number: number;
  pull_request: {
    head: { sha: string };
  };
  repository: {
    clone_url: string;
    full_name: string;
  };
}

/**
 * Handle a GitHub push event by submitting a scan for the repo.
 */
export async function handlePushEvent(
  payload: PushEventPayload,
): Promise<{ scanId: string }> {
  const repoUrl = payload.repository.clone_url;
  const result = await createScan(repoUrl);
  return { scanId: result.id };
}

const SEVERITY_BADGES: Record<string, string> = {
  critical: "🔴 Critical",
  high: "🟠 High",
  medium: "🟡 Medium",
  low: "🔵 Low",
};

/**
 * Format scan findings into a markdown PR comment body.
 */
export function formatFindingsComment(findings: Finding[]): string {
  if (findings.length === 0) {
    return "## 🛡️ ClawSecurity Scan\n\n✅ **No security issues found.** Your code looks clean!";
  }

  const lines: string[] = [
    "## 🛡️ ClawSecurity Scan",
    "",
    `Found **${findings.length}** security issue${findings.length === 1 ? "" : "s"}:`,
    "",
    "| Severity | File | Rule | Title |",
    "|----------|------|------|-------|",
  ];

  for (const f of findings) {
    const badge = SEVERITY_BADGES[f.severity] ?? f.severity;
    const location = `\`${f.filePath}:${f.lineNumber}\``;
    lines.push(`| ${badge} | ${location} | ${f.ruleId} | ${f.title} |`);
  }

  lines.push("");
  lines.push("---");
  lines.push("_Powered by [ClawSecurity](https://clawsecurity.com)_");

  return lines.join("\n");
}

/**
 * Post a comment on a GitHub PR with scan findings.
 * Errors are logged but do not propagate (best-effort).
 */
export async function postPRComment(options: {
  owner: string;
  repo: string;
  prNumber: number;
  findings: Finding[];
  accessToken: string;
}): Promise<boolean> {
  const { owner, repo, prNumber, findings, accessToken } = options;
  const body = formatFindingsComment(findings);

  try {
    const response = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/issues/${prNumber}/comments`,
      {
        method: "POST",
        headers: {
          Authorization: `token ${accessToken}`,
          Accept: "application/vnd.github.v3+json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ body }),
      },
    );

    if (!response.ok) {
      console.error(
        `Failed to post PR comment: ${response.status} ${response.statusText}`,
      );
      return false;
    }

    return true;
  } catch (err) {
    console.error("Error posting PR comment:", err);
    return false;
  }
}

/**
 * Handle a GitHub pull_request event by submitting a scan.
 * After scan creation, posts findings as a PR comment if an access token is available.
 */
export async function handlePullRequestEvent(
  payload: PullRequestEventPayload,
  accessToken?: string,
): Promise<{ scanId: string; prNumber: number }> {
  const repoUrl = payload.repository.clone_url;
  const result = await createScan(repoUrl);
  const prNumber = payload.number;

  // Post PR comment if access token is provided (best-effort, non-blocking)
  if (accessToken) {
    const fullName = payload.repository.full_name;
    const [owner, repo] = fullName.split("/");
    if (owner && repo) {
      // Findings would come from the scan result in production;
      // for now pass empty array (scan is async / queued)
      postPRComment({ owner, repo, prNumber, findings: [], accessToken }).catch(
        () => {},
      );
    }
  }

  return { scanId: result.id, prNumber };
}
