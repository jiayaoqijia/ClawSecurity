import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  getFindings,
  getActivity,
  getStats,
  getRules,
  dismissFinding,
  syncToCloud,
  checkRuleUpdates,
  getSubscription,
} from "./api";

// Use vi.hoisted so the mock fn is available in the hoisted vi.mock factory
const { mockInvoke } = vi.hoisted(() => ({
  mockInvoke: vi.fn(),
}));

vi.mock("@tauri-apps/api", () => ({
  core: { invoke: mockInvoke },
  event: {
    listen: vi.fn().mockResolvedValue(() => {}),
    emit: vi.fn().mockResolvedValue(undefined),
  },
}));

describe("api", () => {
  beforeEach(() => {
    mockInvoke.mockReset();
  });

  it("getFindings returns data from invoke", async () => {
    const mockFindings = [
      {
        id: "f-1",
        scan_id: null,
        source: "watcher",
        engine: "semgrep",
        rule_id: "xss",
        severity: "high",
        file_path: "app.ts",
        line_number: 10,
        title: "XSS",
        description: null,
        synced_at: null,
        dismissed: false,
      },
    ];
    mockInvoke.mockResolvedValue({
      success: true,
      data: mockFindings,
      error: null,
    });

    const result = await getFindings();
    expect(result).toHaveLength(1);
    expect(result[0]!.id).toBe("f-1");
  });

  it("getActivity returns activity log", async () => {
    mockInvoke.mockResolvedValue({
      success: true,
      data: [{ id: 1, action: "exec", blocked: false }],
      error: null,
    });
    const result = await getActivity();
    expect(result).toHaveLength(1);
  });

  it("getStats returns finding stats", async () => {
    mockInvoke.mockResolvedValue({
      success: true,
      data: { critical: 1, high: 2, medium: 3, low: 4, total: 10, unsynced: 5 },
      error: null,
    });
    const result = await getStats();
    expect(result.total).toBe(10);
    expect(result.unsynced).toBe(5);
  });

  it("getRules returns rule versions", async () => {
    mockInvoke.mockResolvedValue({
      success: true,
      data: [
        { rule_id: "xss", version: "1.0.0", content: "...", updated_at: null },
      ],
      error: null,
    });
    const result = await getRules();
    expect(result).toHaveLength(1);
    expect(result[0]!.rule_id).toBe("xss");
  });

  it("dismissFinding calls invoke", async () => {
    mockInvoke.mockResolvedValue({
      success: true,
      data: "dismissed",
      error: null,
    });
    const result = await dismissFinding("f-1");
    expect(result).toBe("dismissed");
  });

  it("syncToCloud returns synced count", async () => {
    mockInvoke.mockResolvedValue({
      success: true,
      data: 5,
      error: null,
    });
    const result = await syncToCloud();
    expect(result).toBe(5);
  });

  it("checkRuleUpdates returns updated count", async () => {
    mockInvoke.mockResolvedValue({
      success: true,
      data: 3,
      error: null,
    });
    const result = await checkRuleUpdates();
    expect(result).toBe(3);
  });

  it("throws on error response", async () => {
    mockInvoke.mockResolvedValue({
      success: false,
      data: null,
      error: "database locked",
    });
    await expect(getFindings()).rejects.toThrow("database locked");
  });

  it("throws on null data with success", async () => {
    mockInvoke.mockResolvedValue({
      success: true,
      data: null,
      error: null,
    });
    await expect(getFindings()).rejects.toThrow("Unknown error");
  });

  it("getSubscription returns subscription and usage", async () => {
    const mockData = {
      subscription: {
        tier: "pro",
        status: "active",
        currentPeriodEnd: "2025-02-01T00:00:00Z",
        cancelAtPeriodEnd: false,
        limits: {
          scansPerMonth: -1,
          fixesPerMonth: 5,
          priorityQueue: true,
          teamMembers: 0,
          apiAccess: false,
          dedicatedSupport: false,
        },
      },
      usage: {
        fixesUsedThisMonth: 3,
        fixesRemaining: 2,
        scansThisMonth: 10,
        periodEnd: "2025-02-01T00:00:00Z",
      },
    };
    mockInvoke.mockResolvedValue({
      success: true,
      data: mockData,
      error: null,
    });

    const result = await getSubscription();
    expect(result.subscription.tier).toBe("pro");
    expect(result.usage.fixesUsedThisMonth).toBe(3);
  });
});
