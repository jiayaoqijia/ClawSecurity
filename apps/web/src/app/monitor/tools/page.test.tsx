import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ToolsMonitorPage from "./page";

vi.mock("@/lib/utils", () => ({
  cn: (...inputs: string[]) => inputs.filter(Boolean).join(" "),
}));

vi.mock("@/components/ui/card", () => ({
  Card: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div data-testid="card" className={className}>{children}</div>
  ),
  CardContent: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
  CardHeader: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
  CardTitle: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <h2 className={className}>{children}</h2>
  ),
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
  Badge: ({ children, className }: { children: React.ReactNode; className?: string; variant?: string }) => (
    <span data-testid="badge" className={className}>{children}</span>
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
  TabsTrigger: ({ children, value }: { children: React.ReactNode; value: string }) => (
    <button data-testid={`tab-${value}`} data-value={value}>{children}</button>
  ),
  TabsContent: ({ children, value }: { children: React.ReactNode; value: string }) => (
    <div data-testid={`tab-content-${value}`}>{children}</div>
  ),
}));

vi.mock("@/components/ui/table", () => ({
  Table: ({ children }: { children: React.ReactNode }) => <table>{children}</table>,
  TableHeader: ({ children }: { children: React.ReactNode }) => <thead>{children}</thead>,
  TableBody: ({ children }: { children: React.ReactNode }) => <tbody>{children}</tbody>,
  TableRow: ({ children }: { children: React.ReactNode }) => <tr>{children}</tr>,
  TableHead: ({ children }: { children: React.ReactNode }) => <th>{children}</th>,
  TableCell: ({ children, colSpan, className }: { children: React.ReactNode; colSpan?: number; className?: string }) => (
    <td colSpan={colSpan} className={className}>{children}</td>
  ),
}));

vi.mock("lucide-react", () => ({
  Wrench: () => <span data-testid="icon-wrench" />,
  Server: () => <span data-testid="icon-server" />,
  BarChart3: () => <span data-testid="icon-bar-chart" />,
  ShieldCheck: () => <span data-testid="icon-shield-check" />,
  ShieldAlert: () => <span data-testid="icon-shield-alert" />,
  ShieldQuestion: () => <span data-testid="icon-shield-question" />,
  ShieldBan: () => <span data-testid="icon-shield-ban" />,
}));

describe("ToolsMonitorPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders page title", () => {
    render(<ToolsMonitorPage />);
    expect(screen.getAllByText("Tool & MCP Monitor").length).toBeGreaterThanOrEqual(1);
  });

  it("displays summary cards", () => {
    render(<ToolsMonitorPage />);
    expect(screen.getAllByText("Total Calls").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Blocked").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("MCP Servers").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Block Rate").length).toBeGreaterThanOrEqual(1);
  });

  it("shows correct total call count", () => {
    render(<ToolsMonitorPage />);
    expect(screen.getAllByText("8").length).toBeGreaterThanOrEqual(1);
  });

  it("shows correct blocked count", () => {
    render(<ToolsMonitorPage />);
    const blockedEls = screen.getAllByText("2");
    expect(blockedEls.length).toBeGreaterThan(0);
  });

  it("renders all tabs", () => {
    render(<ToolsMonitorPage />);
    expect(screen.getAllByTestId("tab-calls").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId("tab-servers").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId("tab-statistics").length).toBeGreaterThanOrEqual(1);
  });

  it("displays tool calls in table", () => {
    render(<ToolsMonitorPage />);
    expect(screen.getAllByText("read_file").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("exec_shell").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("write_file").length).toBeGreaterThanOrEqual(1);
  });

  it("shows risk level badges", () => {
    render(<ToolsMonitorPage />);
    const badges = screen.getAllByTestId("badge");
    const safeBadges = badges.filter((b) => b.textContent === "safe");
    expect(safeBadges.length).toBeGreaterThan(0);
    const criticalBadges = badges.filter((b) => b.textContent === "critical");
    expect(criticalBadges.length).toBeGreaterThan(0);
  });

  it("shows blocked/allowed status badges", () => {
    render(<ToolsMonitorPage />);
    const badges = screen.getAllByTestId("badge");
    const blockedBadges = badges.filter((b) => b.textContent === "Blocked");
    const allowedBadges = badges.filter((b) => b.textContent === "Allowed");
    expect(blockedBadges.length).toBeGreaterThan(0);
    expect(allowedBadges.length).toBeGreaterThan(0);
  });

  it("filters tool calls by agent", () => {
    render(<ToolsMonitorPage />);
    const agentFilter = screen.getAllByLabelText("Filter by agent")[0];
    fireEvent.change(agentFilter, { target: { value: "worker-2" } });
    expect(screen.getAllByText("exec_shell").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("execute_code").length).toBeGreaterThanOrEqual(1);
  });

  it("filters tool calls by risk level", () => {
    render(<ToolsMonitorPage />);
    const riskFilter = screen.getAllByLabelText("Filter by risk level")[0];
    fireEvent.change(riskFilter, { target: { value: "critical" } });
    expect(screen.getAllByText("exec_shell").length).toBeGreaterThanOrEqual(1);
  });

  it("renders status filter dropdown", () => {
    render(<ToolsMonitorPage />);
    const statusFilters = screen.getAllByLabelText("Filter by status");
    expect(statusFilters.length).toBeGreaterThanOrEqual(1);
    // Verify it has the expected options
    const options = statusFilters[0].querySelectorAll("option");
    expect(options.length).toBe(3); // all, blocked, allowed
  });

  it("displays MCP server cards", () => {
    render(<ToolsMonitorPage />);
    expect(screen.getAllByText("mcp-search").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("mcp-comms").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("mcp-data").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("mcp-untrusted").length).toBeGreaterThanOrEqual(1);
  });

  it("shows trust level badges for MCP servers", () => {
    render(<ToolsMonitorPage />);
    const badges = screen.getAllByTestId("badge");
    const trustedBadges = badges.filter((b) => b.textContent === "trusted");
    const blockedBadges = badges.filter((b) => b.textContent === "blocked");
    expect(trustedBadges.length).toBeGreaterThan(0);
    expect(blockedBadges.length).toBeGreaterThan(0);
  });

  it("shows allowed tools for each server", () => {
    render(<ToolsMonitorPage />);
    expect(screen.getAllByText("search_web").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("search_docs").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("send_email").length).toBeGreaterThanOrEqual(1);
  });

  it("shows Never for servers without audit date", () => {
    render(<ToolsMonitorPage />);
    expect(screen.getAllByText("Never").length).toBeGreaterThanOrEqual(1);
  });

  it("displays tool calls chart", () => {
    render(<ToolsMonitorPage />);
    expect(screen.getAllByTestId("calls-chart").length).toBeGreaterThanOrEqual(1);
  });

  it("shows top risky tools table", () => {
    render(<ToolsMonitorPage />);
    expect(screen.getAllByText("Top Risky Tools").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("87%").length).toBeGreaterThanOrEqual(1);
  });

  it("shows chart legend", () => {
    render(<ToolsMonitorPage />);
    // "Total Calls" appears both in summary card and legend
    expect(screen.getAllByText("Total Calls").length).toBeGreaterThanOrEqual(2);
  });
});
