import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock DB module
vi.mock("../db/index.js", () => ({
  db: {
    insert: vi.fn(),
    select: vi.fn(),
    delete: vi.fn(),
  },
}));

// Mock schema
vi.mock("../db/schema.js", () => ({
  githubIntegrations: {
    id: "id",
    userId: "userId",
    repoUrl: "repoUrl",
    webhookSecret: "webhookSecret",
    installationId: "installationId",
    enabled: "enabled",
    createdAt: "createdAt",
  },
}));

// Mock github-service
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
const { github } = await import("../routes/github.js");

function buildApp() {
  const app = new Hono();
  // Inject a fake user for auth-required routes
  app.use("/api/v1/github/repos/*", async (c, next) => {
    c.set("user", { id: "user-001", email: "test@example.com", name: "Test", role: "user", createdAt: "2026-01-15T00:00:00.000Z" });
    await next();
  });
  app.use("/api/v1/github/repos", async (c, next) => {
    c.set("user", { id: "user-001", email: "test@example.com", name: "Test", role: "user", createdAt: "2026-01-15T00:00:00.000Z" });
    await next();
  });
  app.route("/api/v1/github", github);
  return app;
}

describe("github integration (e2e)", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("POST /repos registers a GitHub repo integration", async () => {
    const mockIntegration = {
      id: "gh-int-001",
      repoUrl: "https://github.com/test/repo",
      webhookSecret: "abc123",
      enabled: true,
      createdAt: new Date("2026-01-15T00:00:00Z"),
    };

    const returningMock = vi.fn().mockResolvedValue([mockIntegration]);
    const valuesMock = vi.fn().mockReturnValue({ returning: returningMock });
    vi.mocked(db.insert).mockReturnValue({ values: valuesMock } as any);

    const res = await app.request("/api/v1/github/repos", {
      method: "POST",
      body: JSON.stringify({ repoUrl: "https://github.com/test/repo" }),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.id).toBe("gh-int-001");
    expect(body.repoUrl).toBe("https://github.com/test/repo");
    expect(body.enabled).toBe(true);
  });

  it("POST /webhook with push event triggers auto-scan", async () => {
    const integration = {
      id: "gh-int-001",
      repoUrl: "https://github.com/test/repo.git",
      webhookSecret: "secret-key",
      enabled: true,
    };

    // Mock DB lookup for integration
    const limitMock = vi.fn().mockResolvedValue([integration]);
    const whereMock = vi.fn().mockReturnValue({ limit: limitMock });
    const fromMock = vi.fn().mockReturnValue({ where: whereMock });
    vi.mocked(db.select).mockReturnValue({ from: fromMock } as any);

    vi.mocked(verifyWebhookSignature).mockReturnValue(true);
    vi.mocked(handlePushEvent).mockResolvedValue({ scanId: "scan-auto-001" });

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
        "X-Hub-Signature-256": "sha256=fakesig",
      },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.received).toBe(true);
    expect(body.event).toBe("push");
    expect(body.scanId).toBe("scan-auto-001");
    expect(vi.mocked(handlePushEvent)).toHaveBeenCalled();
  });

  it("POST /webhook with pull_request event triggers auto-scan", async () => {
    const integration = {
      id: "gh-int-001",
      repoUrl: "https://github.com/test/repo.git",
      webhookSecret: "secret-key",
      enabled: true,
    };

    const limitMock = vi.fn().mockResolvedValue([integration]);
    const whereMock = vi.fn().mockReturnValue({ limit: limitMock });
    const fromMock = vi.fn().mockReturnValue({ where: whereMock });
    vi.mocked(db.select).mockReturnValue({ from: fromMock } as any);

    vi.mocked(verifyWebhookSignature).mockReturnValue(true);
    vi.mocked(handlePullRequestEvent).mockResolvedValue({
      scanId: "scan-pr-001",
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
        "X-Hub-Signature-256": "sha256=fakesig",
      },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.received).toBe(true);
    expect(body.event).toBe("pull_request");
    expect(body.scanId).toBe("scan-pr-001");
    expect(body.prNumber).toBe(42);
  });

  it("POST /webhook rejects invalid signature", async () => {
    const integration = {
      id: "gh-int-001",
      repoUrl: "https://github.com/test/repo.git",
      webhookSecret: "secret-key",
      enabled: true,
    };

    const limitMock = vi.fn().mockResolvedValue([integration]);
    const whereMock = vi.fn().mockReturnValue({ limit: limitMock });
    const fromMock = vi.fn().mockReturnValue({ where: whereMock });
    vi.mocked(db.select).mockReturnValue({ from: fromMock } as any);

    vi.mocked(verifyWebhookSignature).mockReturnValue(false);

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
        "X-GitHub-Event": "push",
        "X-Hub-Signature-256": "sha256=invalidsig",
      },
    });

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("Invalid webhook signature");
    expect(vi.mocked(handlePushEvent)).not.toHaveBeenCalled();
  });

  it("GET /repos returns registered integrations", async () => {
    const integrations = [
      {
        id: "gh-int-001",
        repoUrl: "https://github.com/test/repo1",
        installationId: null,
        enabled: true,
        createdAt: new Date("2026-01-15T00:00:00Z"),
      },
      {
        id: "gh-int-002",
        repoUrl: "https://github.com/test/repo2",
        installationId: "inst-123",
        enabled: false,
        createdAt: new Date("2026-01-16T00:00:00Z"),
      },
    ];

    const whereMock = vi.fn().mockResolvedValue(integrations);
    const fromMock = vi.fn().mockReturnValue({ where: whereMock });
    vi.mocked(db.select).mockReturnValue({ from: fromMock } as any);

    const res = await app.request("/api/v1/github/repos");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveLength(2);
    expect(body[0].id).toBe("gh-int-001");
    expect(body[1].id).toBe("gh-int-002");
  });

  it("DELETE /repos/:id removes an integration", async () => {
    const deletedIntegration = {
      id: "gh-int-001",
      repoUrl: "https://github.com/test/repo",
    };

    const returningMock = vi.fn().mockResolvedValue([deletedIntegration]);
    const whereMock = vi.fn().mockReturnValue({ returning: returningMock });
    vi.mocked(db.delete).mockReturnValue({ where: whereMock } as any);

    const res = await app.request("/api/v1/github/repos/gh-int-001", {
      method: "DELETE",
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.deleted).toBe(true);
    expect(body.id).toBe("gh-int-001");
  });

  it("POST /repos rejects missing repoUrl", async () => {
    const res = await app.request("/api/v1/github/repos", {
      method: "POST",
      body: JSON.stringify({}),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBeDefined();
  });

  it("POST /webhook rejects missing headers", async () => {
    const res = await app.request("/api/v1/github/webhook", {
      method: "POST",
      body: JSON.stringify({ repository: { clone_url: "https://github.com/test/repo.git" } }),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Missing required GitHub webhook headers");
  });
});
