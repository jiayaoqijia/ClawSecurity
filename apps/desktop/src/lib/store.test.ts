import { describe, it, expect, beforeEach } from "vitest";
import { useAppStore, getFilteredFindings, type AppState } from "./store";
import type { LocalFinding } from "./api";

function makeFinding(overrides: Partial<LocalFinding> = {}): LocalFinding {
  return {
    id: "f-1",
    scan_id: null,
    source: "watcher",
    engine: "semgrep",
    rule_id: "xss",
    severity: "high",
    file_path: "app.ts",
    line_number: 10,
    title: "XSS found",
    description: null,
    synced_at: null,
    dismissed: false,
    ...overrides,
  };
}

describe("useAppStore", () => {
  beforeEach(() => {
    useAppStore.setState({
      page: "dashboard",
      findings: [],
      activity: [],
      rules: [],
      stats: { critical: 0, high: 0, medium: 0, low: 0, total: 0, unsynced: 0 },
      severityFilter: "all",
      sourceFilter: "all",
      showDismissed: false,
      isScanning: false,
    });
  });

  it("sets page", () => {
    useAppStore.getState().setPage("findings");
    expect(useAppStore.getState().page).toBe("findings");
  });

  it("sets findings", () => {
    const findings = [makeFinding()];
    useAppStore.getState().setFindings(findings);
    expect(useAppStore.getState().findings).toHaveLength(1);
  });

  it("sets stats", () => {
    useAppStore.getState().setStats({ critical: 2, high: 3, medium: 1, low: 0, total: 6, unsynced: 4 });
    const stats = useAppStore.getState().stats;
    expect(stats.critical).toBe(2);
    expect(stats.total).toBe(6);
  });

  it("updates settings partially", () => {
    useAppStore.getState().updateSettings({ autoSync: false });
    expect(useAppStore.getState().settings.autoSync).toBe(false);
    // Other settings unchanged
    expect(useAppStore.getState().settings.scanIntervalSecs).toBe(60);
  });

  it("updates sync status partially", () => {
    useAppStore.getState().setSyncStatus({ isConnected: true });
    const sync = useAppStore.getState().syncStatus;
    expect(sync.isConnected).toBe(true);
    expect(sync.isSyncing).toBe(false);
  });

  it("sets scanning state", () => {
    useAppStore.getState().setIsScanning(true);
    expect(useAppStore.getState().isScanning).toBe(true);
  });

  it("sets subscription", () => {
    const sub = {
      tier: "pro" as const,
      status: "active" as const,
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
    };
    useAppStore.getState().setSubscription(sub);
    expect(useAppStore.getState().subscription).toEqual(sub);
  });

  it("sets usage", () => {
    const usage = {
      fixesUsedThisMonth: 3,
      fixesRemaining: 2,
      scansThisMonth: 10,
      periodEnd: "2025-02-01T00:00:00Z",
    };
    useAppStore.getState().setUsage(usage);
    expect(useAppStore.getState().usage).toEqual(usage);
  });

  it("clears subscription to null", () => {
    useAppStore.getState().setSubscription(null);
    expect(useAppStore.getState().subscription).toBeNull();
  });
});

describe("getFilteredFindings", () => {
  const findings: LocalFinding[] = [
    makeFinding({ id: "1", severity: "critical", source: "watcher", dismissed: false }),
    makeFinding({ id: "2", severity: "high", source: "process", dismissed: false }),
    makeFinding({ id: "3", severity: "medium", source: "watcher", dismissed: true }),
    makeFinding({ id: "4", severity: "low", source: "network", dismissed: false }),
  ];

  function makeState(overrides: Partial<AppState> = {}): AppState {
    return {
      ...useAppStore.getState(),
      findings,
      severityFilter: "all",
      sourceFilter: "all",
      showDismissed: false,
      ...overrides,
    } as AppState;
  }

  it("excludes dismissed by default", () => {
    const result = getFilteredFindings(makeState());
    expect(result).toHaveLength(3);
    expect(result.every((f) => !f.dismissed)).toBe(true);
  });

  it("includes dismissed when showDismissed is true", () => {
    const result = getFilteredFindings(makeState({ showDismissed: true }));
    expect(result).toHaveLength(4);
  });

  it("filters by severity", () => {
    const result = getFilteredFindings(makeState({ severityFilter: "critical" }));
    expect(result).toHaveLength(1);
    expect(result[0].severity).toBe("critical");
  });

  it("filters by source", () => {
    const result = getFilteredFindings(makeState({ sourceFilter: "watcher" }));
    expect(result).toHaveLength(1); // Only non-dismissed watcher
    expect(result[0].source).toBe("watcher");
  });

  it("combines severity and source filters", () => {
    const result = getFilteredFindings(
      makeState({ severityFilter: "high", sourceFilter: "process" }),
    );
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("2");
  });

  it("returns empty when no matches", () => {
    const result = getFilteredFindings(
      makeState({ severityFilter: "critical", sourceFilter: "network" }),
    );
    expect(result).toHaveLength(0);
  });
});
