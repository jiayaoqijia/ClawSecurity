import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { notificationPreferences } from "../db/schema.js";

const notifications = new Hono();

notifications.get("/settings", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized", status: 401 }, 401);
  }
  const userId = user.id;

  const [prefs] = await db
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, userId));

  if (!prefs) {
    // Return defaults when no preferences record exists
    return c.json({
      emailOnScanComplete: true,
      emailOnHighSeverity: true,
      slackWebhookUrl: null,
    });
  }

  return c.json({
    emailOnScanComplete: prefs.emailOnScanComplete,
    emailOnHighSeverity: prefs.emailOnHighSeverity,
    slackWebhookUrl: prefs.slackWebhookUrl,
  });
});

notifications.put("/settings", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Unauthorized", status: 401 }, 401);
  }
  const userId = user.id;

  const body = await c.req.json<{
    emailOnScanComplete?: boolean;
    emailOnHighSeverity?: boolean;
    slackWebhookUrl?: string | null;
  }>();

  // Validate boolean fields
  if (
    body.emailOnScanComplete !== undefined &&
    typeof body.emailOnScanComplete !== "boolean"
  ) {
    return c.json(
      { error: "emailOnScanComplete must be a boolean", status: 400 },
      400,
    );
  }
  if (
    body.emailOnHighSeverity !== undefined &&
    typeof body.emailOnHighSeverity !== "boolean"
  ) {
    return c.json(
      { error: "emailOnHighSeverity must be a boolean", status: 400 },
      400,
    );
  }

  const [existing] = await db
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, userId));

  if (existing) {
    const [updated] = await db
      .update(notificationPreferences)
      .set({
        emailOnScanComplete:
          body.emailOnScanComplete ?? existing.emailOnScanComplete,
        emailOnHighSeverity:
          body.emailOnHighSeverity ?? existing.emailOnHighSeverity,
        slackWebhookUrl:
          body.slackWebhookUrl !== undefined
            ? body.slackWebhookUrl
            : existing.slackWebhookUrl,
        updatedAt: new Date(),
      })
      .where(eq(notificationPreferences.userId, userId))
      .returning();

    return c.json({
      emailOnScanComplete: updated!.emailOnScanComplete,
      emailOnHighSeverity: updated!.emailOnHighSeverity,
      slackWebhookUrl: updated!.slackWebhookUrl,
    });
  }

  const [created] = await db
    .insert(notificationPreferences)
    .values({
      userId,
      emailOnScanComplete: body.emailOnScanComplete ?? true,
      emailOnHighSeverity: body.emailOnHighSeverity ?? true,
      slackWebhookUrl: body.slackWebhookUrl ?? null,
    })
    .returning();

  return c.json({
    emailOnScanComplete: created!.emailOnScanComplete,
    emailOnHighSeverity: created!.emailOnHighSeverity,
    slackWebhookUrl: created!.slackWebhookUrl,
  });
});

export { notifications };
