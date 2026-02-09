import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock drizzle-orm
vi.mock("drizzle-orm", () => ({
  eq: vi.fn((...args: unknown[]) => args),
}));

// Mock DB
vi.mock("../db/index.js", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
  },
}));

// Mock schema
vi.mock("../db/schema.js", () => ({
  notificationPreferences: {
    id: "notification_preferences.id",
    userId: "notification_preferences.userId",
    emailOnScanComplete: "notification_preferences.emailOnScanComplete",
    emailOnHighSeverity: "notification_preferences.emailOnHighSeverity",
    slackWebhookUrl: "notification_preferences.slackWebhookUrl",
    createdAt: "notification_preferences.createdAt",
    updatedAt: "notification_preferences.updatedAt",
  },
}));

const { db } = await import("../db/index.js");
const { notifications } = await import("./notifications.js");

function buildApp(userId?: string) {
  const app = new Hono();
  // Simulate auth middleware setting user
  app.use("*", async (c, next) => {
    if (userId) {
      c.set("user" as never, { id: userId, email: "test@example.com", name: "Test", role: "user" } as never);
    }
    await next();
  });
  app.route("/api/v1/notifications", notifications);
  return app;
}

describe("notification routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/v1/notifications/settings", () => {
    it("returns 401 when not authenticated", async () => {
      const app = buildApp();
      const res = await app.request("/api/v1/notifications/settings");

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBe("Unauthorized");
    });

    it("returns defaults when no preferences exist", async () => {
      const app = buildApp("user-123");

      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([]),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      const res = await app.request("/api/v1/notifications/settings");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.emailOnScanComplete).toBe(true);
      expect(body.emailOnHighSeverity).toBe(true);
      expect(body.slackWebhookUrl).toBeNull();
    });

    it("returns stored preferences when they exist", async () => {
      const app = buildApp("user-123");

      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([
          {
            emailOnScanComplete: false,
            emailOnHighSeverity: true,
            slackWebhookUrl: "https://hooks.slack.com/test",
          },
        ]),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      const res = await app.request("/api/v1/notifications/settings");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.emailOnScanComplete).toBe(false);
      expect(body.emailOnHighSeverity).toBe(true);
      expect(body.slackWebhookUrl).toBe("https://hooks.slack.com/test");
    });
  });

  describe("PUT /api/v1/notifications/settings", () => {
    it("returns 401 when not authenticated", async () => {
      const app = buildApp();
      const res = await app.request("/api/v1/notifications/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailOnScanComplete: false }),
      });

      expect(res.status).toBe(401);
    });

    it("creates preferences when none exist", async () => {
      const app = buildApp("user-456");

      // select returns no existing record
      const selectChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([]),
      };
      vi.mocked(db.select).mockReturnValue(selectChain as never);

      // insert chain
      const insertChain = {
        values: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([
          {
            emailOnScanComplete: false,
            emailOnHighSeverity: true,
            slackWebhookUrl: null,
          },
        ]),
      };
      vi.mocked(db.insert).mockReturnValue(insertChain as never);

      const res = await app.request("/api/v1/notifications/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailOnScanComplete: false }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.emailOnScanComplete).toBe(false);
      expect(body.emailOnHighSeverity).toBe(true);
    });

    it("creates preferences with all fields specified", async () => {
      const app = buildApp("user-456");

      const selectChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([]),
      };
      vi.mocked(db.select).mockReturnValue(selectChain as never);

      const insertChain = {
        values: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([
          {
            emailOnScanComplete: false,
            emailOnHighSeverity: false,
            slackWebhookUrl: "https://hooks.slack.com/new",
          },
        ]),
      };
      vi.mocked(db.insert).mockReturnValue(insertChain as never);

      const res = await app.request("/api/v1/notifications/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emailOnScanComplete: false,
          emailOnHighSeverity: false,
          slackWebhookUrl: "https://hooks.slack.com/new",
        }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.emailOnScanComplete).toBe(false);
      expect(body.emailOnHighSeverity).toBe(false);
      expect(body.slackWebhookUrl).toBe("https://hooks.slack.com/new");
    });

    it("updates existing preferences", async () => {
      const app = buildApp("user-789");

      // select returns existing record
      const selectChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([
          {
            emailOnScanComplete: true,
            emailOnHighSeverity: true,
            slackWebhookUrl: null,
          },
        ]),
      };
      vi.mocked(db.select).mockReturnValue(selectChain as never);

      // update chain
      const updateChain = {
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([
          {
            emailOnScanComplete: true,
            emailOnHighSeverity: false,
            slackWebhookUrl: "https://hooks.slack.com/new",
          },
        ]),
      };
      vi.mocked(db.update).mockReturnValue(updateChain as never);

      const res = await app.request("/api/v1/notifications/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emailOnHighSeverity: false,
          slackWebhookUrl: "https://hooks.slack.com/new",
        }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.emailOnHighSeverity).toBe(false);
      expect(body.slackWebhookUrl).toBe("https://hooks.slack.com/new");
    });

    it("preserves existing values when partial update is sent", async () => {
      const app = buildApp("user-789");

      const selectChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([
          {
            emailOnScanComplete: false,
            emailOnHighSeverity: true,
            slackWebhookUrl: "https://hooks.slack.com/existing",
          },
        ]),
      };
      vi.mocked(db.select).mockReturnValue(selectChain as never);

      const updateChain = {
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([
          {
            emailOnScanComplete: false,
            emailOnHighSeverity: false,
            slackWebhookUrl: "https://hooks.slack.com/existing",
          },
        ]),
      };
      vi.mocked(db.update).mockReturnValue(updateChain as never);

      const res = await app.request("/api/v1/notifications/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailOnHighSeverity: false }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.emailOnScanComplete).toBe(false);
      expect(body.slackWebhookUrl).toBe("https://hooks.slack.com/existing");
    });

    it("rejects invalid emailOnScanComplete type", async () => {
      const app = buildApp("user-123");

      const res = await app.request("/api/v1/notifications/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailOnScanComplete: "yes" }),
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("emailOnScanComplete must be a boolean");
    });

    it("rejects invalid emailOnHighSeverity type", async () => {
      const app = buildApp("user-123");

      const res = await app.request("/api/v1/notifications/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailOnHighSeverity: 1 }),
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("emailOnHighSeverity must be a boolean");
    });

    it("rejects emailOnScanComplete as number 0", async () => {
      const app = buildApp("user-123");

      const res = await app.request("/api/v1/notifications/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailOnScanComplete: 0 }),
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("emailOnScanComplete must be a boolean");
    });

    it("allows setting slackWebhookUrl to null", async () => {
      const app = buildApp("user-789");

      const selectChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([
          {
            emailOnScanComplete: true,
            emailOnHighSeverity: true,
            slackWebhookUrl: "https://hooks.slack.com/old",
          },
        ]),
      };
      vi.mocked(db.select).mockReturnValue(selectChain as never);

      const updateChain = {
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([
          {
            emailOnScanComplete: true,
            emailOnHighSeverity: true,
            slackWebhookUrl: null,
          },
        ]),
      };
      vi.mocked(db.update).mockReturnValue(updateChain as never);

      const res = await app.request("/api/v1/notifications/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slackWebhookUrl: null }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.slackWebhookUrl).toBeNull();
    });
  });
});
