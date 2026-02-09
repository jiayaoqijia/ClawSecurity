import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock db
vi.mock("../db/index.js", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    delete: vi.fn(),
  },
}));

// Mock schema
vi.mock("../db/schema.js", () => ({
  githubIntegrations: {
    id: "github_integrations.id",
    userId: "github_integrations.user_id",
    repoUrl: "github_integrations.repo_url",
    webhookSecret: "github_integrations.webhook_secret",
    installationId: "github_integrations.installation_id",
    enabled: "github_integrations.enabled",
    createdAt: "github_integrations.created_at",
  },
}));

// Mock drizzle-orm
vi.mock("drizzle-orm", () => ({
  eq: vi.fn((...args: unknown[]) => ["eq", ...args]),
  and: vi.fn((...args: unknown[]) => ["and", ...args]),
}));

// Mock the github service
vi.mock("../services/github-service.js", () => ({
  verifyWebhookSignature: vi.fn(),
  handlePushEvent: vi.fn(),
  handlePullRequestEvent: vi.fn(),
}));

const { db } = await import("../db/index.js");
const {
  verifyWebhookSignature,
  handlePushEvent,
  handlePullRequestEvent,
} = await import("../services/github-service.js");
const { github } = await import("./github.js");

function buildApp() {
  const app = new Hono();
  // Simulate optionalAuth middleware setting user
  app.use("*", async (c, next) => {
    c.set("user", null);
    return next();
  });
  app.route("/api/v1/github", github);
  return app;
}

function buildAppWithUser(user = { id: "user-001", email: "test@test.com", name: "Test", role: "user", createdAt: "2026-01-15T00:00:00.000Z" }) {
  const app = new Hono();
  app.use("*", async (c, next) => {
    c.set("user", user);
    return next();
  });
  app.route("/api/v1/github", github);
  return app;
}

describe("github routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("POST /api/v1/github/webhook", () => {
    const app = buildApp();

    it("returns 400 when GitHub event header is missing", async () => {
      const res = await app.request("/api/v1/github/webhook", {
        method: "POST",
        body: "{}",
        headers: { "X-Hub-Signature-256": "sha256=abc" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Missing required GitHub webhook headers");
    });

    it("returns 400 when signature header is missing", async () => {
      const res = await app.request("/api/v1/github/webhook", {
        method: "POST",
        body: "{}",
        headers: { "X-GitHub-Event": "push" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Missing required GitHub webhook headers");
    });

    it("returns 400 for invalid JSON payload", async () => {
      const res = await app.request("/api/v1/github/webhook", {
        method: "POST",
        body: "not-json",
        headers: {
          "X-GitHub-Event": "push",
          "X-Hub-Signature-256": "sha256=abc",
        },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Invalid JSON payload");
    });

    it("returns 400 when repository info is missing from payload", async () => {
      const res = await app.request("/api/v1/github/webhook", {
        method: "POST",
        body: JSON.stringify({ action: "push" }),
        headers: {
          "Content-Type": "application/json",
          "X-GitHub-Event": "push",
          "X-Hub-Signature-256": "sha256=abc",
        },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Missing repository information in payload");
    });

    it("returns 404 when no integration found for repo", async () => {
      const mockFrom = vi.fn().mockReturnThis();
      const mockWhere = vi.fn().mockReturnThis();
      const mockLimit = vi.fn().mockResolvedValue([]);
      vi.mocked(db.select).mockReturnValue({
        from: mockFrom,
        where: mockWhere,
        limit: mockLimit,
      } as never);

      const payload = JSON.stringify({
        repository: { clone_url: "https://github.com/test/repo.git" },
      });

      const res = await app.request("/api/v1/github/webhook", {
        method: "POST",
        body: payload,
        headers: {
          "Content-Type": "application/json",
          "X-GitHub-Event": "push",
          "X-Hub-Signature-256": "sha256=abc",
        },
      });

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toBe("No integration found for this repository");
    });

    it("returns 401 when webhook signature is invalid", async () => {
      const mockFrom = vi.fn().mockReturnThis();
      const mockWhere = vi.fn().mockReturnThis();
      const mockLimit = vi.fn().mockResolvedValue([
        { id: "int-001", webhookSecret: "secret-123", enabled: true },
      ]);
      vi.mocked(db.select).mockReturnValue({
        from: mockFrom,
        where: mockWhere,
        limit: mockLimit,
      } as never);

      vi.mocked(verifyWebhookSignature).mockReturnValue(false);

      const payload = JSON.stringify({
        repository: { clone_url: "https://github.com/test/repo.git" },
      });

      const res = await app.request("/api/v1/github/webhook", {
        method: "POST",
        body: payload,
        headers: {
          "Content-Type": "application/json",
          "X-GitHub-Event": "push",
          "X-Hub-Signature-256": "sha256=invalid",
        },
      });

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBe("Invalid webhook signature");
    });

    it("handles push event successfully", async () => {
      const mockFrom = vi.fn().mockReturnThis();
      const mockWhere = vi.fn().mockReturnThis();
      const mockLimit = vi.fn().mockResolvedValue([
        { id: "int-001", webhookSecret: "secret-123", enabled: true },
      ]);
      vi.mocked(db.select).mockReturnValue({
        from: mockFrom,
        where: mockWhere,
        limit: mockLimit,
      } as never);

      vi.mocked(verifyWebhookSignature).mockReturnValue(true);
      vi.mocked(handlePushEvent).mockResolvedValue({ scanId: "scan-001" });

      const payload = JSON.stringify({
        ref: "refs/heads/main",
        repository: {
          clone_url: "https://github.com/test/repo.git",
          full_name: "test/repo",
        },
        after: "abc123",
      });

      const res = await app.request("/api/v1/github/webhook", {
        method: "POST",
        body: payload,
        headers: {
          "Content-Type": "application/json",
          "X-GitHub-Event": "push",
          "X-Hub-Signature-256": "sha256=valid",
        },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.received).toBe(true);
      expect(body.event).toBe("push");
      expect(body.scanId).toBe("scan-001");
    });

    it("handles pull_request opened event successfully", async () => {
      const mockFrom = vi.fn().mockReturnThis();
      const mockWhere = vi.fn().mockReturnThis();
      const mockLimit = vi.fn().mockResolvedValue([
        { id: "int-001", webhookSecret: "secret-123", enabled: true },
      ]);
      vi.mocked(db.select).mockReturnValue({
        from: mockFrom,
        where: mockWhere,
        limit: mockLimit,
      } as never);

      vi.mocked(verifyWebhookSignature).mockReturnValue(true);
      vi.mocked(handlePullRequestEvent).mockResolvedValue({
        scanId: "scan-002",
        prNumber: 42,
      });

      const payload = JSON.stringify({
        action: "opened",
        number: 42,
        pull_request: { head: { sha: "def456" } },
        repository: {
          clone_url: "https://github.com/test/repo.git",
          full_name: "test/repo",
        },
      });

      const res = await app.request("/api/v1/github/webhook", {
        method: "POST",
        body: payload,
        headers: {
          "Content-Type": "application/json",
          "X-GitHub-Event": "pull_request",
          "X-Hub-Signature-256": "sha256=valid",
        },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.received).toBe(true);
      expect(body.event).toBe("pull_request");
      expect(body.scanId).toBe("scan-002");
      expect(body.prNumber).toBe(42);
    });

    it("skips pull_request events with non-scan actions (e.g. closed)", async () => {
      const mockFrom = vi.fn().mockReturnThis();
      const mockWhere = vi.fn().mockReturnThis();
      const mockLimit = vi.fn().mockResolvedValue([
        { id: "int-001", webhookSecret: "secret-123", enabled: true },
      ]);
      vi.mocked(db.select).mockReturnValue({
        from: mockFrom,
        where: mockWhere,
        limit: mockLimit,
      } as never);

      vi.mocked(verifyWebhookSignature).mockReturnValue(true);

      const payload = JSON.stringify({
        action: "closed",
        number: 42,
        pull_request: { head: { sha: "def456" } },
        repository: {
          clone_url: "https://github.com/test/repo.git",
          full_name: "test/repo",
        },
      });

      const res = await app.request("/api/v1/github/webhook", {
        method: "POST",
        body: payload,
        headers: {
          "Content-Type": "application/json",
          "X-GitHub-Event": "pull_request",
          "X-Hub-Signature-256": "sha256=valid",
        },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.skipped).toBe(true);
      expect(handlePullRequestEvent).not.toHaveBeenCalled();
    });

    it("skips unknown event types gracefully", async () => {
      const mockFrom = vi.fn().mockReturnThis();
      const mockWhere = vi.fn().mockReturnThis();
      const mockLimit = vi.fn().mockResolvedValue([
        { id: "int-001", webhookSecret: "secret-123", enabled: true },
      ]);
      vi.mocked(db.select).mockReturnValue({
        from: mockFrom,
        where: mockWhere,
        limit: mockLimit,
      } as never);

      vi.mocked(verifyWebhookSignature).mockReturnValue(true);

      const payload = JSON.stringify({
        repository: {
          clone_url: "https://github.com/test/repo.git",
          full_name: "test/repo",
        },
      });

      const res = await app.request("/api/v1/github/webhook", {
        method: "POST",
        body: payload,
        headers: {
          "Content-Type": "application/json",
          "X-GitHub-Event": "issues",
          "X-Hub-Signature-256": "sha256=valid",
        },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.skipped).toBe(true);
      expect(body.event).toBe("issues");
    });
  });

  describe("POST /api/v1/github/repos", () => {
    it("returns 401 when not authenticated", async () => {
      const app = buildApp();
      const res = await app.request("/api/v1/github/repos", {
        method: "POST",
        body: JSON.stringify({ repoUrl: "https://github.com/test/repo.git" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(401);
    });

    it("returns 400 when repoUrl is missing", async () => {
      const app = buildAppWithUser();
      const res = await app.request("/api/v1/github/repos", {
        method: "POST",
        body: JSON.stringify({}),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("repoUrl is required");
    });

    it("creates a GitHub integration and returns webhook secret", async () => {
      const app = buildAppWithUser();

      const mockValues = vi.fn().mockReturnThis();
      const mockReturning = vi.fn().mockResolvedValue([
        {
          id: "int-001",
          repoUrl: "https://github.com/test/repo.git",
          webhookSecret: "generated-secret",
          enabled: true,
          createdAt: new Date("2026-01-15T00:00:00.000Z"),
        },
      ]);
      vi.mocked(db.insert).mockReturnValue({
        values: mockValues,
        returning: mockReturning,
      } as never);

      const res = await app.request("/api/v1/github/repos", {
        method: "POST",
        body: JSON.stringify({ repoUrl: "https://github.com/test/repo.git" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.id).toBe("int-001");
      expect(body.repoUrl).toBe("https://github.com/test/repo.git");
      expect(body.webhookSecret).toBeDefined();
      expect(body.enabled).toBe(true);
    });
  });

  describe("GET /api/v1/github/repos", () => {
    it("returns 401 when not authenticated", async () => {
      const app = buildApp();
      const res = await app.request("/api/v1/github/repos");

      expect(res.status).toBe(401);
    });

    it("returns list of integrations for authenticated user", async () => {
      const app = buildAppWithUser();

      const mockFrom = vi.fn().mockReturnThis();
      const mockWhere = vi.fn().mockResolvedValue([
        {
          id: "int-001",
          repoUrl: "https://github.com/test/repo.git",
          installationId: null,
          enabled: true,
          createdAt: new Date("2026-01-15T00:00:00.000Z"),
        },
      ]);
      vi.mocked(db.select).mockReturnValue({
        from: mockFrom,
        where: mockWhere,
      } as never);

      const res = await app.request("/api/v1/github/repos");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(1);
      expect(body[0].id).toBe("int-001");
    });
  });

  describe("DELETE /api/v1/github/repos/:id", () => {
    it("returns 401 when not authenticated", async () => {
      const app = buildApp();
      const res = await app.request("/api/v1/github/repos/int-001", {
        method: "DELETE",
      });

      expect(res.status).toBe(401);
    });

    it("deletes an integration and returns confirmation", async () => {
      const app = buildAppWithUser();

      const mockWhere = vi.fn().mockReturnThis();
      const mockReturning = vi.fn().mockResolvedValue([
        { id: "int-001" },
      ]);
      vi.mocked(db.delete).mockReturnValue({
        where: mockWhere,
        returning: mockReturning,
      } as never);

      const res = await app.request("/api/v1/github/repos/int-001", {
        method: "DELETE",
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.deleted).toBe(true);
      expect(body.id).toBe("int-001");
    });

    it("returns 404 when integration not found", async () => {
      const app = buildAppWithUser();

      const mockWhere = vi.fn().mockReturnThis();
      const mockReturning = vi.fn().mockResolvedValue([]);
      vi.mocked(db.delete).mockReturnValue({
        where: mockWhere,
        returning: mockReturning,
      } as never);

      const res = await app.request("/api/v1/github/repos/nonexistent", {
        method: "DELETE",
      });

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toBe("Integration not found");
    });
  });
});
