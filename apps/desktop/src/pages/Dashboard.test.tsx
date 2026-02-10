import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { Dashboard } from "./Dashboard";
import { useAppStore } from "@/lib/store";
import type { LocalFinding, ActivityLogEntry } from "@/lib/api";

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

function makeActivity(overrides: Partial<ActivityLogEntry> = {}): ActivityLogEntry {
  return {
    id: 1,
    timestamp: "2025-01-15T10:30:00Z",
    agent_name: "claude-agent",
    pid: 1234,
    action: "exec",
    target: "/usr/bin/curl",
    risk_score: 0.5,
    blocked: false,
    ...overrides,
  };
}

describe("Dashboard", () => {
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
      syncStatus: {
        lastSyncAt: null,
        pendingCount: 0,
        isConnected: false,
        isSyncing: false,
      },
    });
  });

  it("renders the Dashboard heading", () => {
    render(<Dashboard />);
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
  });

  it("renders security score gauge", () => {
    render(<Dashboard />);
    expect(screen.getByText("Security Score")).toBeInTheDocument();
  });

  it("computes score 100 when no findings", () => {
    render(<Dashboard />);
    expect(screen.getByText("100")).toBeInTheDocument();
  });

  it("computes reduced score based on weighted findings", () => {
    useAppStore.setState({
      stats: { critical: 1, high: 2, medium: 0, low: 0, total: 3, unsynced: 0 },
    });
    render(<Dashboard />);
    // score = 100 - (1*10 + 2*5 + 0*2 + 0*1) = 100 - 20 = 80
    expect(screen.getByText("80")).toBeInTheDocument();
  });

  it("clamps score at 0 when many findings", () => {
    useAppStore.setState({
      stats: { critical: 20, high: 0, medium: 0, low: 0, total: 20, unsynced: 0 },
    });
    const { container } = render(<Dashboard />);
    // score = 100 - 200 = clamped to 0
    // Use the score text inside the SecurityScore component (text-3xl font-bold)
    const scoreEl = container.querySelector(".text-3xl.font-bold");
    expect(scoreEl).not.toBeNull();
    expect(scoreEl!.textContent).toBe("0");
  });

  it("renders summary cards with stats", () => {
    useAppStore.setState({
      stats: { critical: 3, high: 5, medium: 2, low: 1, total: 11, unsynced: 4 },
    });
    render(<Dashboard />);
    expect(screen.getByText("Critical")).toBeInTheDocument();
    expect(screen.getByText("High")).toBeInTheDocument();
    expect(screen.getByText("Medium / Low")).toBeInTheDocument();
    // Check that the summary card counts are rendered (use getAllByText since values may appear elsewhere)
    expect(screen.getAllByText("3").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("5").length).toBeGreaterThanOrEqual(1);
  });

  it("shows total findings and unsynced count", () => {
    useAppStore.setState({
      stats: { critical: 0, high: 0, medium: 0, low: 0, total: 10, unsynced: 3 },
    });
    render(<Dashboard />);
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("shows Offline when not connected", () => {
    render(<Dashboard />);
    expect(screen.getByText("Offline")).toBeInTheDocument();
  });

  it("shows Connected when connected", () => {
    useAppStore.setState({
      syncStatus: {
        lastSyncAt: null,
        pendingCount: 0,
        isConnected: true,
        isSyncing: false,
      },
    });
    render(<Dashboard />);
    expect(screen.getByText("Connected")).toBeInTheDocument();
  });

  it("shows 'No findings yet.' when no findings", () => {
    render(<Dashboard />);
    expect(screen.getByText("No findings yet.")).toBeInTheDocument();
  });

  it("shows recent findings (max 5, excluding dismissed)", () => {
    const findings = [
      makeFinding({ id: "1", title: "Finding A" }),
      makeFinding({ id: "2", title: "Finding B" }),
      makeFinding({ id: "3", title: "Finding C", dismissed: true }),
    ];
    useAppStore.setState({ findings });
    render(<Dashboard />);
    expect(screen.getByText("Finding A")).toBeInTheDocument();
    expect(screen.getByText("Finding B")).toBeInTheDocument();
    expect(screen.queryByText("Finding C")).not.toBeInTheDocument();
  });

  it("shows 'No agent activity yet.' when no activity", () => {
    render(<Dashboard />);
    expect(screen.getByText("No agent activity yet.")).toBeInTheDocument();
  });

  it("shows recent activity entries", () => {
    const activity = [
      makeActivity({ id: 1, action: "exec", target: "/bin/ls" }),
      makeActivity({ id: 2, action: "file_write", target: "/tmp/test.txt" }),
    ];
    useAppStore.setState({ activity });
    render(<Dashboard />);
    expect(screen.getByText("exec")).toBeInTheDocument();
    expect(screen.getByText("file_write")).toBeInTheDocument();
  });

  it("shows BLOCKED indicator on blocked activity", () => {
    useAppStore.setState({
      activity: [makeActivity({ blocked: true })],
    });
    render(<Dashboard />);
    expect(screen.getByText("BLOCKED")).toBeInTheDocument();
  });

  it("shows subscription tier badge when subscribed", () => {
    useAppStore.setState({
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
    });
    render(<Dashboard />);
    expect(screen.getByText("pro")).toBeInTheDocument();
    expect(screen.getByText("3/5 fixes")).toBeInTheDocument();
  });

  it("shows Unlimited fixes for enterprise tier", () => {
    useAppStore.setState({
      subscription: {
        tier: "enterprise",
        status: "active",
        currentPeriodEnd: "2025-02-01T00:00:00Z",
        cancelAtPeriodEnd: false,
        limits: {
          scansPerMonth: -1,
          fixesPerMonth: -1,
          priorityQueue: true,
          teamMembers: -1,
          apiAccess: true,
          dedicatedSupport: true,
        },
      },
      usage: {
        fixesUsedThisMonth: 50,
        fixesRemaining: -1,
        scansThisMonth: 100,
        periodEnd: "2025-02-01T00:00:00Z",
      },
    });
    render(<Dashboard />);
    expect(screen.getByText("enterprise")).toBeInTheDocument();
    expect(screen.getByText("Unlimited fixes")).toBeInTheDocument();
  });
});
