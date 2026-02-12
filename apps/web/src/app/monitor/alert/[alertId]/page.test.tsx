import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import AlertDetailPage from "./page";

const mockUseParams = vi.fn();

vi.mock("next/navigation", () => ({
  useParams: () => mockUseParams(),
}));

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
    asChild,
    ...props
  }: {
    children: React.ReactNode;
    disabled?: boolean;
    onClick?: () => void;
    asChild?: boolean;
    className?: string;
    variant?: string;
    size?: string;
  }) =>
    asChild ? (
      <>{children}</>
    ) : (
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

vi.mock("@/components/ui/separator", () => ({
  Separator: ({ orientation }: { orientation?: string; className?: string }) => (
    <hr data-testid="separator" data-orientation={orientation} />
  ),
}));

vi.mock("lucide-react", () => ({
  Shield: () => <span data-testid="icon-shield" />,
  AlertTriangle: () => <span data-testid="icon-alert-triangle" />,
  ArrowLeft: () => <span data-testid="icon-arrow-left" />,
  Clock: () => <span data-testid="icon-clock" />,
  Cpu: () => <span data-testid="icon-cpu" />,
  Globe: () => <span data-testid="icon-globe" />,
  FileText: () => <span data-testid="icon-file-text" />,
  CheckCircle2: () => <span data-testid="icon-check-circle" />,
  XCircle: () => <span data-testid="icon-x-circle" />,
  ArrowUpCircle: () => <span data-testid="icon-arrow-up-circle" />,
  Eye: () => <span data-testid="icon-eye" />,
}));

describe("AlertDetailPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseParams.mockReturnValue({ alertId: "alert-123" });
  });

  it("renders page title with alert description", () => {
    render(<AlertDetailPage />);
    expect(screen.getAllByText(/Prompt Injection Detected/).length).toBeGreaterThanOrEqual(1);
  });

  it("displays the alert ID from route params", () => {
    render(<AlertDetailPage />);
    expect(screen.getAllByText(/alert-123/).length).toBeGreaterThanOrEqual(1);
  });

  it("shows severity badge", () => {
    render(<AlertDetailPage />);
    const badges = screen.getAllByTestId("badge");
    const severityBadge = badges.find((b) => b.textContent === "critical");
    expect(severityBadge).toBeDefined();
  });

  it("displays risk score meter", () => {
    render(<AlertDetailPage />);
    expect(screen.getAllByText("92/100").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId("risk-score-bar").length).toBeGreaterThanOrEqual(1);
  });

  it("shows OWASP risk tags", () => {
    render(<AlertDetailPage />);
    expect(screen.getAllByText(/ASI01: Agent Goal Hijack/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/ASI02: Tool Misuse/).length).toBeGreaterThanOrEqual(1);
  });

  it("displays process information section", () => {
    render(<AlertDetailPage />);
    expect(screen.getAllByText("Process Information").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("48291").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("agent-runner").length).toBeGreaterThanOrEqual(1);
  });

  it("displays network context section", () => {
    render(<AlertDetailPage />);
    expect(screen.getAllByText("Network Context").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("198.51.100.42").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("HTTPS").length).toBeGreaterThanOrEqual(1);
  });

  it("shows related events timeline", () => {
    render(<AlertDetailPage />);
    expect(screen.getAllByText(/Outbound HTTPS connection/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/ignore previous instructions/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Attempted call to unverified MCP server/).length).toBeGreaterThanOrEqual(1);
  });

  it("renders policy match section", () => {
    render(<AlertDetailPage />);
    expect(screen.getAllByText("Block prompt injection").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("input rail").length).toBeGreaterThanOrEqual(1);
  });

  it("renders action buttons", () => {
    render(<AlertDetailPage />);
    expect(screen.getAllByText("Acknowledge").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Dismiss").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Resolve").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Escalate").length).toBeGreaterThanOrEqual(1);
  });

  it("updates status when action button is clicked", () => {
    render(<AlertDetailPage />);
    const ackButtons = screen.getAllByText("Acknowledge");
    const ackButton = ackButtons[0].closest("button");
    expect(ackButton?.disabled).toBe(false);
    fireEvent.click(ackButton!);
    // After acknowledging, status is no longer "open" so acknowledge is disabled
    expect(ackButton?.disabled).toBe(true);
  });

  it("disables resolve after already resolved", () => {
    render(<AlertDetailPage />);
    const resolveButtons = screen.getAllByText("Resolve");
    const resolveButton = resolveButtons[0].closest("button");
    expect(resolveButton?.disabled).toBe(false);
    fireEvent.click(resolveButton!);
    expect(resolveButton?.disabled).toBe(true);
  });

  it("handles missing alertId gracefully", () => {
    mockUseParams.mockReturnValue({});
    render(<AlertDetailPage />);
    expect(screen.getAllByText(/unknown/).length).toBeGreaterThanOrEqual(1);
  });
});
