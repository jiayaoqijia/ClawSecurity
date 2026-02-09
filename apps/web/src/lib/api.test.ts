import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  ApiError,
  submitScan,
  getScan,
  getScanFindings,
  getFixPreview,
  purchaseFix,
  createStripeCheckout,
  getFixPatch,
  getBillingStats,
  getBillingHistory,
  getWorkers,
  getPoolStatus,
  getDashboardStats,
  getScans,
  getGithubIntegrations,
  addGithubIntegration,
  removeGithubIntegration,
  listSchedules,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  getNotificationSettings,
  updateNotificationSettings,
  API_BASE,
} from "./api";

const mockFetch = vi.fn();
globalThis.fetch = mockFetch;

function jsonResponse(data: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? "OK" : "Error",
    json: () => Promise.resolve(data),
  });
}

function errorResponse(status: number, body?: Record<string, string>) {
  return Promise.resolve({
    ok: false,
    status,
    statusText: "Error",
    json: () => (body ? Promise.resolve(body) : Promise.reject(new Error("no json"))),
  });
}

beforeEach(() => {
  mockFetch.mockReset();
});

describe("API_BASE", () => {
  it("defaults to localhost:3001", () => {
    expect(API_BASE).toBe("http://localhost:3001");
  });
});

describe("ApiError", () => {
  it("has name, message, and status", () => {
    const err = new ApiError("not found", 404);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("ApiError");
    expect(err.message).toBe("not found");
    expect(err.status).toBe(404);
  });
});

describe("apiFetch error handling", () => {
  it("throws ApiError with body.error on non-ok response", async () => {
    mockFetch.mockReturnValue(errorResponse(400, { error: "bad input" }));
    await expect(getScans()).rejects.toThrow(ApiError);
    try {
      await getScans();
    } catch (e) {
      const err = e as ApiError;
      expect(err.message).toBe("bad input");
      expect(err.status).toBe(400);
    }
  });

  it("falls back to statusText when json body has no error field", async () => {
    mockFetch.mockReturnValue(errorResponse(500, {}));
    await expect(getScans()).rejects.toThrow(ApiError);
  });

  it("falls back to statusText when json parsing fails", async () => {
    mockFetch.mockReturnValue(errorResponse(502));
    await expect(getScans()).rejects.toThrow(ApiError);
  });
});

describe("request headers", () => {
  it("sets Content-Type: application/json on all requests", async () => {
    mockFetch.mockReturnValue(jsonResponse([]));
    await getScans();
    const [, init] = mockFetch.mock.calls[0];
    expect(init.headers["Content-Type"]).toBe("application/json");
  });
});

describe("submitScan", () => {
  it("sends POST to /api/v1/scan with repoUrl", async () => {
    const response = { id: "scan-1", repoUrl: "https://github.com/test/repo", status: "pending", findingsCount: 0, createdAt: "2025-01-01" };
    mockFetch.mockReturnValue(jsonResponse(response));

    const result = await submitScan("https://github.com/test/repo");
    expect(result).toEqual(response);

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/scan`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ repoUrl: "https://github.com/test/repo" });
  });
});

describe("getScan", () => {
  it("sends GET to /api/v1/scan/:id", async () => {
    const response = { id: "scan-1", repoUrl: "https://github.com/test/repo", status: "completed", findingsCount: 3, createdAt: "2025-01-01" };
    mockFetch.mockReturnValue(jsonResponse(response));

    const result = await getScan("scan-1");
    expect(result).toEqual(response);

    const [url] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/scan/scan-1`);
  });

  it("encodes special characters in id", async () => {
    mockFetch.mockReturnValue(jsonResponse({}));
    await getScan("scan/special&id");
    const [url] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/scan/scan%2Fspecial%26id`);
  });
});

describe("getScanFindings", () => {
  it("sends GET with no query params when no opts", async () => {
    mockFetch.mockReturnValue(jsonResponse([]));
    await getScanFindings("scan-1");
    const [url] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/scan/scan-1/findings`);
  });

  it("appends severity query param", async () => {
    mockFetch.mockReturnValue(jsonResponse([]));
    await getScanFindings("scan-1", { severity: "high" });
    const [url] = mockFetch.mock.calls[0];
    expect(url).toContain("severity=high");
  });

  it("appends limit and offset query params", async () => {
    mockFetch.mockReturnValue(jsonResponse([]));
    await getScanFindings("scan-1", { limit: 10, offset: 20 });
    const [url] = mockFetch.mock.calls[0];
    expect(url).toContain("limit=10");
    expect(url).toContain("offset=20");
  });

  it("handles offset=0 correctly", async () => {
    mockFetch.mockReturnValue(jsonResponse([]));
    await getScanFindings("scan-1", { offset: 0 });
    const [url] = mockFetch.mock.calls[0];
    expect(url).toContain("offset=0");
  });
});

describe("getFixPreview", () => {
  it("sends POST with findingId", async () => {
    const response = { findingId: "f-1", redactedPatch: "...", locCount: 5, priceCents: 5, currency: "usd" };
    mockFetch.mockReturnValue(jsonResponse(response));

    const result = await getFixPreview("f-1");
    expect(result).toEqual(response);

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/fix/preview`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ findingId: "f-1" });
  });
});

describe("purchaseFix", () => {
  it("sends POST with fixId and paymentMethod", async () => {
    mockFetch.mockReturnValue(jsonResponse({ fixId: "fix-1", status: "paid" }));

    const result = await purchaseFix("fix-1", "stripe");
    expect(result.fixId).toBe("fix-1");

    const [, init] = mockFetch.mock.calls[0];
    expect(JSON.parse(init.body)).toEqual({ fixId: "fix-1", paymentMethod: "stripe" });
  });
});

describe("createStripeCheckout", () => {
  it("sends POST with fixId and priceCents", async () => {
    mockFetch.mockReturnValue(jsonResponse({ url: "https://checkout.stripe.com/session-1" }));

    const result = await createStripeCheckout("fix-1", 500);
    expect(result.url).toBe("https://checkout.stripe.com/session-1");

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/fix/checkout`);
    expect(JSON.parse(init.body)).toEqual({ fixId: "fix-1", priceCents: 500 });
  });
});

describe("getFixPatch", () => {
  it("sends GET to /api/v1/fix/:id/patch", async () => {
    mockFetch.mockReturnValue(jsonResponse({ patch: "diff --git..." }));

    const result = await getFixPatch("fix-1");
    expect(result.patch).toBe("diff --git...");

    const [url] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/fix/fix-1/patch`);
  });
});

describe("getBillingStats", () => {
  it("sends GET to /api/v1/billing", async () => {
    const stats = { totalSpent: 100, totalLoc: 50, paymentCount: 2, averageRate: 1 };
    mockFetch.mockReturnValue(jsonResponse(stats));

    const result = await getBillingStats();
    expect(result).toEqual(stats);

    const [url] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/billing`);
  });
});

describe("getBillingHistory", () => {
  it("sends GET with no query params when no opts", async () => {
    mockFetch.mockReturnValue(jsonResponse([]));
    await getBillingHistory();
    const [url] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/billing/history`);
  });

  it("appends days and method query params", async () => {
    mockFetch.mockReturnValue(jsonResponse([]));
    await getBillingHistory({ days: 30, method: "stripe" });
    const [url] = mockFetch.mock.calls[0];
    expect(url).toContain("days=30");
    expect(url).toContain("method=stripe");
  });
});

describe("getWorkers", () => {
  it("sends GET to /api/v1/workers", async () => {
    mockFetch.mockReturnValue(jsonResponse([]));
    await getWorkers();
    const [url] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/workers`);
  });
});

describe("getPoolStatus", () => {
  it("sends GET to /api/v1/pool", async () => {
    const pool = { activeWorkers: 2, totalWorkers: 5, queueDepth: 0, avgScanTimeMs: 1000, utilization: 0.4 };
    mockFetch.mockReturnValue(jsonResponse(pool));

    const result = await getPoolStatus();
    expect(result).toEqual(pool);
  });
});

describe("getDashboardStats", () => {
  it("aggregates data from scans and billing", async () => {
    const scans = [
      { id: "s1", repoUrl: "r1", status: "completed", findingsCount: 3, createdAt: "2025-01-01" },
      { id: "s2", repoUrl: "r2", status: "completed", findingsCount: 2, createdAt: "2025-01-02" },
      { id: "s3", repoUrl: "r3", status: "pending", findingsCount: 0, createdAt: "2025-01-03" },
    ];
    const billing = { totalSpent: 300, totalLoc: 30, paymentCount: 1, averageRate: 1 };

    mockFetch.mockImplementation((url: string) => {
      if (url.endsWith("/api/v1/scan")) return jsonResponse(scans);
      if (url.endsWith("/api/v1/billing")) return jsonResponse(billing);
      return jsonResponse({});
    });

    const result = await getDashboardStats();
    expect(result.totalScans).toBe(3);
    expect(result.criticalFindings).toBe(5); // 3 + 2 completed scan findings
    expect(result.fixesApplied).toBe(1);
    // healthScore = max(0, 100 - (5-1)*5) = 80
    expect(result.healthScore).toBe(80);
  });

  it("handles fetch failures gracefully", async () => {
    mockFetch.mockRejectedValue(new Error("network"));

    const result = await getDashboardStats();
    expect(result.totalScans).toBe(0);
    expect(result.criticalFindings).toBe(0);
    expect(result.fixesApplied).toBe(0);
    expect(result.healthScore).toBe(100);
  });

  it("computes healthScore=100 when no findings", async () => {
    mockFetch.mockImplementation((url: string) => {
      if (url.endsWith("/api/v1/scan")) return jsonResponse([]);
      if (url.endsWith("/api/v1/billing")) return jsonResponse(null);
      return jsonResponse({});
    });

    const result = await getDashboardStats();
    expect(result.healthScore).toBe(100);
  });
});

describe("getScans", () => {
  it("sends GET to /api/v1/scan", async () => {
    mockFetch.mockReturnValue(jsonResponse([]));
    await getScans();
    const [url] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/scan`);
  });
});

describe("getGithubIntegrations", () => {
  it("sends GET to /api/v1/github/repos", async () => {
    mockFetch.mockReturnValue(jsonResponse([]));
    await getGithubIntegrations();
    const [url] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/github/repos`);
  });
});

describe("addGithubIntegration", () => {
  it("sends POST with repoUrl", async () => {
    const integration = { id: "gh-1", repoUrl: "https://github.com/test/repo", enabled: true, createdAt: "2025-01-01" };
    mockFetch.mockReturnValue(jsonResponse(integration));

    const result = await addGithubIntegration("https://github.com/test/repo");
    expect(result).toEqual(integration);

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/github/repos`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ repoUrl: "https://github.com/test/repo" });
  });
});

describe("removeGithubIntegration", () => {
  it("sends DELETE to /api/v1/github/repos/:id", async () => {
    mockFetch.mockReturnValue(jsonResponse(undefined));
    await removeGithubIntegration("gh-1");

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/github/repos/gh-1`);
    expect(init.method).toBe("DELETE");
  });
});

describe("listSchedules", () => {
  it("sends GET to /api/v1/schedules", async () => {
    mockFetch.mockReturnValue(jsonResponse([]));
    await listSchedules();
    const [url] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/schedules`);
  });
});

describe("createSchedule", () => {
  it("sends POST with schedule data", async () => {
    const data = { repoUrl: "https://github.com/test/repo", cronExpression: "0 0 * * *", engines: ["semgrep"] };
    mockFetch.mockReturnValue(jsonResponse({ id: "sch-1", ...data, enabled: true, lastRunAt: null, nextRunAt: null, createdAt: "2025-01-01" }));

    await createSchedule(data);

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/schedules`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual(data);
  });
});

describe("updateSchedule", () => {
  it("sends PUT to /api/v1/schedules/:id", async () => {
    mockFetch.mockReturnValue(jsonResponse({}));
    await updateSchedule("sch-1", { enabled: false });

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/schedules/sch-1`);
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({ enabled: false });
  });
});

describe("deleteSchedule", () => {
  it("sends DELETE to /api/v1/schedules/:id", async () => {
    mockFetch.mockReturnValue(jsonResponse(undefined));
    await deleteSchedule("sch-1");

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/schedules/sch-1`);
    expect(init.method).toBe("DELETE");
  });
});

describe("getNotificationSettings", () => {
  it("sends GET to /api/v1/notifications/settings", async () => {
    const settings = { emailOnScanComplete: true, emailOnHighSeverity: false, slackWebhookUrl: null };
    mockFetch.mockReturnValue(jsonResponse(settings));

    const result = await getNotificationSettings();
    expect(result).toEqual(settings);
  });
});

describe("updateNotificationSettings", () => {
  it("sends PUT with partial settings", async () => {
    mockFetch.mockReturnValue(jsonResponse({ emailOnScanComplete: false, emailOnHighSeverity: false, slackWebhookUrl: null }));

    await updateNotificationSettings({ emailOnScanComplete: false });

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe(`${API_BASE}/api/v1/notifications/settings`);
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({ emailOnScanComplete: false });
  });
});
