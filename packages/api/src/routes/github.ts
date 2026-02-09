import { Hono } from "hono";
import { randomBytes } from "node:crypto";
import { eq, and } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import { githubIntegrations } from "../db/schema.js";
import {
  verifyWebhookSignature,
  handlePushEvent,
  handlePullRequestEvent,
} from "../services/github-service.js";
import type {
  PushEventPayload,
  PullRequestEventPayload,
} from "../services/github-service.js";

const registerRepoSchema = z.object({
  repoUrl: z.string({ error: "repoUrl is required" }).min(1, "repoUrl is required"),
  installationId: z.string().optional(),
});

const github = new Hono();

/**
 * POST /webhook - Receive GitHub webhook events (unauthenticated, uses signature verification)
 */
github.post("/webhook", async (c) => {
  const event = c.req.header("X-GitHub-Event");
  const signature = c.req.header("X-Hub-Signature-256");

  if (!event || !signature) {
    return c.json({ error: "Missing required GitHub webhook headers" }, 400);
  }

  const body = await c.req.text();

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(body) as Record<string, unknown>;
  } catch {
    return c.json({ error: "Invalid JSON payload" }, 400);
  }

  // Look up the repo URL from the payload to find the matching integration
  const repository = payload["repository"] as { clone_url?: string } | undefined;
  if (!repository?.clone_url) {
    return c.json({ error: "Missing repository information in payload" }, 400);
  }

  const [integration] = await db
    .select()
    .from(githubIntegrations)
    .where(
      and(
        eq(githubIntegrations.repoUrl, repository.clone_url),
        eq(githubIntegrations.enabled, true),
      ),
    )
    .limit(1);

  if (!integration) {
    return c.json({ error: "No integration found for this repository" }, 404);
  }

  if (!verifyWebhookSignature(body, signature, integration.webhookSecret)) {
    return c.json({ error: "Invalid webhook signature" }, 401);
  }

  if (event === "push") {
    const result = await handlePushEvent(payload as unknown as PushEventPayload);
    return c.json({ received: true, event, ...result });
  }

  if (event === "pull_request") {
    const prPayload = payload as unknown as PullRequestEventPayload;
    if (prPayload.action === "opened" || prPayload.action === "synchronize") {
      const accessToken = process.env.GITHUB_ACCESS_TOKEN;
      const result = await handlePullRequestEvent(prPayload, accessToken);
      return c.json({ received: true, event, ...result });
    }
    return c.json({ received: true, event, action: prPayload.action, skipped: true });
  }

  // Ignore other event types
  return c.json({ received: true, event, skipped: true });
});

/**
 * POST /repos - Register a repo for webhook integration (requires auth)
 */
github.post("/repos", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const raw = await c.req.json();
  const parsed = registerRepoSchema.safeParse(raw);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((e) => e.message).join(", ");
    return c.json({ error: msg, status: 400 }, 400);
  }

  const body = parsed.data;

  const webhookSecret = randomBytes(32).toString("hex");

  const [integration] = await db
    .insert(githubIntegrations)
    .values({
      userId: user.id,
      repoUrl: body.repoUrl,
      webhookSecret,
      installationId: body.installationId ?? null,
    })
    .returning();

  if (!integration) throw new Error("Failed to create GitHub integration");

  return c.json(
    {
      id: integration.id,
      repoUrl: integration.repoUrl,
      webhookSecret,
      enabled: integration.enabled,
      createdAt: integration.createdAt?.toISOString(),
    },
    201,
  );
});

/**
 * GET /repos - List registered repos for the authenticated user
 */
github.get("/repos", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const integrations = await db
    .select({
      id: githubIntegrations.id,
      repoUrl: githubIntegrations.repoUrl,
      installationId: githubIntegrations.installationId,
      enabled: githubIntegrations.enabled,
      createdAt: githubIntegrations.createdAt,
    })
    .from(githubIntegrations)
    .where(eq(githubIntegrations.userId, user.id));

  return c.json(integrations);
});

/**
 * DELETE /repos/:id - Unregister a repo integration
 */
github.delete("/repos/:id", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Authentication required", status: 401 }, 401);
  }

  const id = c.req.param("id");
  const [deleted] = await db
    .delete(githubIntegrations)
    .where(
      and(
        eq(githubIntegrations.id, id),
        eq(githubIntegrations.userId, user.id),
      ),
    )
    .returning();

  if (!deleted) {
    return c.json({ error: "Integration not found", status: 404 }, 404);
  }

  return c.json({ deleted: true, id: deleted.id });
});

export { github };
