import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import TimelinePage from "./page";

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
  CardHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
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

vi.mock("lucide-react", () => ({
  Clock: () => <span data-testid="icon-clock" />,
  ChevronDown: () => <span data-testid="icon-chevron-down" />,
  ChevronUp: () => <span data-testid="icon-chevron-up" />,
  Filter: () => <span data-testid="icon-filter" />,
}));

describe("TimelinePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders page title", () => {
    render(<TimelinePage />);
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.textContent).toBe("Timeline");
  });

  it("renders time range buttons", () => {
    render(<TimelinePage />);
    expect(screen.getAllByText("1h").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("6h").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("24h").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("7d").length).toBeGreaterThanOrEqual(1);
  });

  it("renders agent filter dropdown", () => {
    render(<TimelinePage />);
    const agentFilter = screen.getAllByLabelText("Filter by agent")[0];
    expect(agentFilter).toBeDefined();
  });

  it("renders severity filter checkboxes", () => {
    render(<TimelinePage />);
    const checkboxes = screen.getAllByRole("checkbox");
    // 5 severity checkboxes (may be multiple due to React renders)
    expect(checkboxes.length).toBeGreaterThanOrEqual(5);
  });

  it("displays events grouped by agent", () => {
    render(<TimelinePage />);
    // Use 7d range to ensure all events show
    fireEvent.click(screen.getAllByText("7d")[0]);
    expect(screen.getAllByText("worker-1").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("worker-2").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("worker-3").length).toBeGreaterThanOrEqual(1);
  });

  it("shows severity badges on events", () => {
    render(<TimelinePage />);
    const badges = screen.getAllByTestId("badge");
    const criticalBadges = badges.filter((b) => b.textContent === "critical");
    expect(criticalBadges.length).toBeGreaterThan(0);
  });

  it("shows OWASP risk tags on events", () => {
    render(<TimelinePage />);
    expect(screen.getAllByText(/ASI01: Agent Goal Hijack/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/ASI02: Tool Misuse/).length).toBeGreaterThanOrEqual(1);
  });

  it("shows event type badges", () => {
    render(<TimelinePage />);
    const badges = screen.getAllByTestId("badge");
    const eventBadges = badges.filter((b) => b.textContent === "prompt_injection");
    expect(eventBadges.length).toBeGreaterThan(0);
  });

  it("expands event details on click", () => {
    render(<TimelinePage />);
    const firstEvent = screen.getAllByTestId("event-tl-001")[0];
    fireEvent.click(firstEvent);
    expect(screen.getAllByText("PID: 48291").length).toBeGreaterThanOrEqual(1);
  });

  it("renders expandable event buttons", () => {
    render(<TimelinePage />);
    // Events have clickable buttons for expanding details
    const eventButtons = screen.getAllByTestId("event-tl-001");
    expect(eventButtons.length).toBeGreaterThanOrEqual(1);
    // Chevron icons should be present
    const chevrons = screen.getAllByTestId("icon-chevron-down");
    expect(chevrons.length).toBeGreaterThan(0);
  });

  it("shows network info when expanded", () => {
    render(<TimelinePage />);
    const networkEvent = screen.getAllByTestId("event-tl-002")[0];
    fireEvent.click(networkEvent);
    expect(screen.getAllByText("IP: 198.51.100.42").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Port: 443").length).toBeGreaterThanOrEqual(1);
  });

  it("filters events by time range", () => {
    render(<TimelinePage />);
    fireEvent.click(screen.getAllByText("1h")[0]);
    expect(screen.getAllByText(/Showing.*events in last 1h/).length).toBeGreaterThanOrEqual(1);
  });

  it("filters events by agent", () => {
    render(<TimelinePage />);
    // First use 7d to show all events
    fireEvent.click(screen.getAllByText("7d")[0]);
    const agentFilter = screen.getAllByLabelText("Filter by agent")[0];
    fireEvent.change(agentFilter, { target: { value: "worker-1" } });
    // worker-1 should be visible
    expect(screen.getAllByText("worker-1").length).toBeGreaterThanOrEqual(1);
  });

  it("filters events by severity checkbox", () => {
    render(<TimelinePage />);
    // Count high severity badges before filtering
    const beforeBadges = screen.getAllByTestId("badge");
    const beforeHighCount = beforeBadges.filter((b) => b.textContent === "high").length;
    // Click severity checkboxes to uncheck "high"
    const checkboxes = screen.getAllByRole("checkbox");
    // Find the "high" checkbox (second severity)
    fireEvent.click(checkboxes[1]); // high
    const afterBadges = screen.getAllByTestId("badge");
    const afterHighCount = afterBadges.filter((b) => b.textContent === "high").length;
    expect(afterHighCount).toBeLessThan(beforeHighCount);
  });

  it("shows event count per agent group", () => {
    render(<TimelinePage />);
    const badges = screen.getAllByTestId("badge");
    const countBadges = badges.filter((b) => b.textContent?.includes("event"));
    expect(countBadges.length).toBeGreaterThan(0);
  });

  it("shows no events message when all severities unchecked", () => {
    render(<TimelinePage />);
    const checkboxes = screen.getAllByRole("checkbox");
    checkboxes.forEach((cb) => fireEvent.click(cb));
    expect(screen.getAllByText(/No events found/).length).toBeGreaterThanOrEqual(1);
  });
});
