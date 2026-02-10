import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import MonitorPage from "./page";

const mockGetAlerts = vi.fn();
const mockGetAlertStats = vi.fn();
const mockGetDynamicEvents = vi.fn();
const mockGetDynamicStats = vi.fn();
const mockUpdateAlert = vi.fn();

vi.mock("@/lib/api", () => ({
  getAlerts: (...args: unknown[]) => mockGetAlerts(...args),
  getAlertStats: (...args: unknown[]) => mockGetAlertStats(...args),
  getDynamicEvents: (...args: unknown[]) => mockGetDynamicEvents(...args),
  getDynamicStats: (...args: unknown[]) => mockGetDynamicStats(...args),
  updateAlert: (...args: unknown[]) => mockUpdateAlert(...args),
}));

vi.mock("@/lib/utils", () => ({
  cn: (...inputs: string[]) => inputs.filter(Boolean).join(" "),
}));

vi.mock("@/components/ui/card", () => ({
  Card: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => (
    <div data-testid="card" className={className}>
      {children}
    </div>
  ),
  CardContent: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <div className={className}>{children}</div>,
  CardHeader: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <div className={className}>{children}</div>,
  CardTitle: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <h2 className={className}>{children}</h2>,
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    disabled,
    onClick,
    ...props
  }: {
    children: React.ReactNode;
    disabled?: boolean;
    onClick?: () => void;
    className?: string;
    variant?: string;
    size?: string;
  }) => (
    <button disabled={disabled} onClick={onClick} {...props}>
      {children}
    </button>
  ),
}));

vi.mock("@/components/ui/badge", () => ({
  Badge: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
    variant?: string;
  }) => (
    <span data-testid="badge" className={className}>
      {children}
    </span>
  ),
}));

vi.mock("@/components/ui/separator", () => ({
  Separator: () => <hr data-testid="separator" />,
}));

vi.mock("@/components/ui/skeleton", () => ({
  Skeleton: ({ className }: { className?: string }) => (
    <div data-testid="skeleton" className={className} />
  ),
}));

vi.mock("@/components/ui/tabs", () => ({
  Tabs: ({
    children,
    value,
    onValueChange,
  }: {
    children: React.ReactNode;
    value: string;
    onValueChange: (v: string) => void;
  }) => (
    <div data-testid="tabs" data-value={value} data-onchange={onValueChange ? "yes" : "no"}>
      {children}
    </div>
  ),
  TabsList: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="tabs-list">{children}</div>
  ),
  TabsTrigger: ({
    children,
    value,
  }: {
    children: React.ReactNode;
    value: string;
  }) => (
    <button data-testid={`tab-${value}`} data-value={value}>
      {children}
    </button>
  ),
  TabsContent: ({
    children,
    value,
  }: {
    children: React.ReactNode;
    value: string;
  }) => <div data-testid={`tab-content-${value}`}>{children}</div>,
}));

vi.mock("lucide-react", () => ({
  Shield: () => <span data-testid="icon-shield" />,
  AlertTriangle: () => <span data-testid="icon-alert-triangle" />,
  Bell: () => <span data-testid="icon-bell" />,
  Activity: () => <span data-testid="icon-activity" />,
  Eye: () => <span data-testid="icon-eye" />,
  Check: () => <span data-testid="icon-check" />,
  CheckCircle2: () => <span data-testid="icon-check-circle" />,
  XCircle: () => <span data-testid="icon-x-circle" />,
  Terminal: () => <span data-testid="icon-terminal" />,
  Loader2: ({ className }: { className?: string }) => (
    <span data-testid="icon-loader" className={className} />
  ),
  ChevronLeft: () => <span data-testid="icon-chevron-left" />,
  ChevronRight: () => <span data-testid="icon-chevron-right" />,
}));

function setupDefaultMocks() {
  mockGetAlertStats.mockResolvedValue({
    total: 5,
    open: 3,
    acknowledged: 1,
    resolved: 1,
    dismissed: 0,
    critical: 1,
    high: 2,
    medium: 1,
    low: 1,
  });
  mockGetDynamicStats.mockResolvedValue({
    totalEvents: 42,
    eventsWithDetections: 7,
    eventsByType: { stdout: 20, stderr: 12, network_request: 10 },
  });
  mockGetAlerts.mockResolvedValue([
    {
      id: "a1",
      type: "scan_finding",
      severity: "critical",
      title: "SQL Injection Found",
      description: "Potential SQL injection in login handler",
      source: "scanner",
      status: "open",
      metadata: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: "a2",
      type: "suspicious_activity",
      severity: "high",
      title: "Unusual Network Request",
      description: "Agent attempted to access external API",
      source: "dynamic-analysis",
      status: "acknowledged",
      metadata: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ]);
  mockGetDynamicEvents.mockResolvedValue([
    {
      id: "e1",
      sessionId: "s1",
      agentName: "worker-1",
      eventType: "stdout",
      content: "Scanning repository for vulnerabilities...",
      detections: [],
      createdAt: new Date().toISOString(),
    },
    {
      id: "e2",
      sessionId: "s1",
      agentName: "worker-1",
      eventType: "network_request",
      content: "GET https://example.com/api/data",
      detections: [{ rule: "exfil-detect", severity: "high", description: "Potential data exfiltration" }],
      createdAt: new Date().toISOString(),
    },
  ]);
  mockUpdateAlert.mockResolvedValue({ id: "a1", status: "acknowledged" });
}

describe("MonitorPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupDefaultMocks();
  });

  it("renders monitor heading", async () => {
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(screen.getAllByText("Monitor").length).toBeGreaterThanOrEqual(1);
  });

  it("renders tab triggers", async () => {
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(screen.getAllByTestId("tab-overview").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId("tab-alerts").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId("tab-activity").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId("tab-live").length).toBeGreaterThanOrEqual(1);
  });

  it("renders all four tab content sections", async () => {
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(screen.getAllByTestId("tab-content-overview").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId("tab-content-alerts").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId("tab-content-activity").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId("tab-content-live").length).toBeGreaterThanOrEqual(1);
  });

  it("renders overview stat cards", async () => {
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(screen.getAllByText("Open Alerts").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Events Today").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Detections").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Security Score").length).toBeGreaterThanOrEqual(1);
  });

  it("displays open alert count from stats", async () => {
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(screen.getAllByText("3").length).toBeGreaterThanOrEqual(1);
  });

  it("displays dynamic stats values", async () => {
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(screen.getAllByText("42").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("7").length).toBeGreaterThanOrEqual(1);
  });

  it("shows critical badge when critical alerts exist", async () => {
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(screen.getAllByText("1 critical").length).toBeGreaterThanOrEqual(1);
  });

  it("calculates security score correctly", async () => {
    await act(async () => {
      render(<MonitorPage />);
    });
    // 100 - 3 open * 5 = 85
    expect(screen.getAllByText("85").length).toBeGreaterThanOrEqual(1);
  });

  it("renders Recent Alerts section heading", async () => {
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(screen.getAllByText("Recent Alerts").length).toBeGreaterThanOrEqual(1);
  });

  it("renders alert list in alerts tab", async () => {
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(screen.getAllByText("SQL Injection Found").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Unusual Network Request").length).toBeGreaterThanOrEqual(1);
  });

  it("renders alert filter dropdowns in alerts tab", async () => {
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(screen.getAllByText("All Severities").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("All Statuses").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("All Types").length).toBeGreaterThanOrEqual(1);
  });

  it("renders empty state in activity tab when not active", async () => {
    await act(async () => {
      render(<MonitorPage />);
    });
    // Activity tab renders empty state since events are not loaded until the tab is active
    expect(screen.getAllByText("No agent activity recorded").length).toBeGreaterThanOrEqual(1);
  });

  it("renders event type filter", async () => {
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(screen.getAllByText("All Event Types").length).toBeGreaterThanOrEqual(1);
  });

  it("shows View All Alerts and View Activity buttons", async () => {
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(screen.getAllByText("View All Alerts").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("View Activity").length).toBeGreaterThanOrEqual(1);
  });

  it("renders pagination buttons", async () => {
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(screen.getAllByText("Previous").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Next").length).toBeGreaterThanOrEqual(1);
  });

  it("shows no-alerts message when stats total is 0", async () => {
    mockGetAlertStats.mockResolvedValue({
      total: 0,
      open: 0,
      acknowledged: 0,
      resolved: 0,
      dismissed: 0,
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
    });
    mockGetAlerts.mockResolvedValue([]);
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(screen.getAllByText(/No alerts/).length).toBeGreaterThanOrEqual(1);
  });
});
