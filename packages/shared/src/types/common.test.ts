import { describe, it, expect } from "vitest";
import type {
  PaginatedResponse,
  ErrorResponse,
  Schedule,
  CreateScheduleInput,
  UpdateScheduleInput,
  GithubIntegration,
  NotificationPreferences,
} from "./common.js";

describe("PaginatedResponse type", () => {
  it("wraps an array of strings", () => {
    const res: PaginatedResponse<string> = {
      data: ["a", "b", "c"],
      total: 3,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    };
    expect(res.data).toHaveLength(3);
    expect(res.total).toBe(3);
    expect(res.totalPages).toBe(1);
  });

  it("wraps an array of objects", () => {
    const res: PaginatedResponse<{ id: string; name: string }> = {
      data: [{ id: "1", name: "test" }],
      total: 1,
      page: 1,
      pageSize: 20,
      totalPages: 1,
    };
    expect(res.data[0]!.id).toBe("1");
  });

  it("represents an empty page", () => {
    const res: PaginatedResponse<unknown> = {
      data: [],
      total: 0,
      page: 1,
      pageSize: 10,
      totalPages: 0,
    };
    expect(res.data).toEqual([]);
    expect(res.total).toBe(0);
  });
});

describe("ErrorResponse type", () => {
  it("has error message and status code", () => {
    const err: ErrorResponse = {
      error: "Not found",
      status: 404,
    };
    expect(err.error).toBe("Not found");
    expect(err.status).toBe(404);
  });

  it("represents server error", () => {
    const err: ErrorResponse = {
      error: "Internal server error",
      status: 500,
    };
    expect(err.status).toBe(500);
  });
});

describe("Schedule type", () => {
  it("has all required fields", () => {
    const schedule: Schedule = {
      id: "sched-001",
      userId: "user-001",
      repoUrl: "https://github.com/test/repo",
      cronExpression: "0 0 * * *",
      engines: ["semgrep", "trivy"],
      enabled: true,
      lastRunAt: "2026-02-09T00:00:00.000Z",
      nextRunAt: "2026-02-10T00:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-02-09T00:00:00.000Z",
    };
    expect(schedule.cronExpression).toBe("0 0 * * *");
    expect(schedule.engines).toHaveLength(2);
    expect(schedule.enabled).toBe(true);
  });

  it("supports null lastRunAt and nextRunAt", () => {
    const schedule: Schedule = {
      id: "sched-002",
      userId: "user-001",
      repoUrl: "https://github.com/test/repo",
      cronExpression: "0 6 * * MON",
      engines: ["semgrep"],
      enabled: false,
      lastRunAt: null,
      nextRunAt: null,
      createdAt: "2026-02-09T00:00:00.000Z",
      updatedAt: "2026-02-09T00:00:00.000Z",
    };
    expect(schedule.lastRunAt).toBeNull();
    expect(schedule.nextRunAt).toBeNull();
  });
});

describe("CreateScheduleInput type", () => {
  it("accepts minimal required fields", () => {
    const input: CreateScheduleInput = {
      repoUrl: "https://github.com/test/repo",
      cronExpression: "0 0 * * *",
      engines: ["semgrep"],
    };
    expect(input.repoUrl).toBeTruthy();
    expect(input.enabled).toBeUndefined();
  });

  it("accepts optional enabled field", () => {
    const input: CreateScheduleInput = {
      repoUrl: "https://github.com/test/repo",
      cronExpression: "*/30 * * * *",
      engines: ["trivy", "osv-scanner"],
      enabled: false,
    };
    expect(input.enabled).toBe(false);
  });
});

describe("UpdateScheduleInput type", () => {
  it("all fields are optional", () => {
    const input: UpdateScheduleInput = {};
    expect(input.cronExpression).toBeUndefined();
    expect(input.engines).toBeUndefined();
    expect(input.enabled).toBeUndefined();
  });

  it("accepts partial update with just enabled", () => {
    const input: UpdateScheduleInput = { enabled: true };
    expect(input.enabled).toBe(true);
  });

  it("accepts full update", () => {
    const input: UpdateScheduleInput = {
      cronExpression: "0 12 * * *",
      engines: ["semgrep"],
      enabled: true,
    };
    expect(input.cronExpression).toBe("0 12 * * *");
    expect(input.engines).toHaveLength(1);
  });
});

describe("GithubIntegration type", () => {
  it("has all required fields", () => {
    const integration: GithubIntegration = {
      id: "gh-001",
      userId: "user-001",
      repoUrl: "https://github.com/test/repo",
      webhookSecret: "whsec_test_fake_secret",
      installationId: "12345",
      enabled: true,
      createdAt: "2026-02-09T00:00:00.000Z",
      updatedAt: "2026-02-09T00:00:00.000Z",
    };
    expect(integration.webhookSecret).toBeTruthy();
    expect(integration.installationId).toBe("12345");
  });

  it("supports null installationId", () => {
    const integration: GithubIntegration = {
      id: "gh-002",
      userId: "user-001",
      repoUrl: "https://github.com/test/repo",
      webhookSecret: "whsec_test_fake",
      installationId: null,
      enabled: false,
      createdAt: "2026-02-09T00:00:00.000Z",
      updatedAt: "2026-02-09T00:00:00.000Z",
    };
    expect(integration.installationId).toBeNull();
  });
});

describe("NotificationPreferences type", () => {
  it("has all required fields", () => {
    const prefs: NotificationPreferences = {
      id: "pref-001",
      userId: "user-001",
      emailOnScanComplete: true,
      emailOnHighSeverity: true,
      slackWebhookUrl: "https://hooks.slack.com/services/T00/B00/test",
      createdAt: "2026-02-09T00:00:00.000Z",
      updatedAt: "2026-02-09T00:00:00.000Z",
    };
    expect(prefs.emailOnScanComplete).toBe(true);
    expect(prefs.slackWebhookUrl).toContain("slack.com");
  });

  it("supports null slackWebhookUrl", () => {
    const prefs: NotificationPreferences = {
      id: "pref-002",
      userId: "user-001",
      emailOnScanComplete: false,
      emailOnHighSeverity: false,
      slackWebhookUrl: null,
      createdAt: "2026-02-09T00:00:00.000Z",
      updatedAt: "2026-02-09T00:00:00.000Z",
    };
    expect(prefs.slackWebhookUrl).toBeNull();
    expect(prefs.emailOnScanComplete).toBe(false);
  });
});
