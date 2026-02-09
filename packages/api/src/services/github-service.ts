import { createHmac, timingSafeEqual } from "node:crypto";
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

/**
 * Handle a GitHub pull_request event by submitting a scan.
 * PR comment posting is stubbed for now.
 */
export async function handlePullRequestEvent(
  payload: PullRequestEventPayload,
): Promise<{ scanId: string; prNumber: number }> {
  const repoUrl = payload.repository.clone_url;
  const result = await createScan(repoUrl);

  // TODO: When scan completes, post findings as PR comment via GitHub API
  // stubbed -- will integrate with GitHub App API in a future phase
  const prNumber = payload.number;

  return { scanId: result.id, prNumber };
}
