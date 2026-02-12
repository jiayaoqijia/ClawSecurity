import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import AlertDetailPage from "./page";
import type { AlertResponse } from "@/lib/api";

const mockUseParams = vi.fn();

vi.mock("next/navigation", () => ({
  useParams: () => mockUseParams(),
}));

const mockGetAlertById = vi.fn();
const mockUpdateAlert = vi.fn();

vi.mock("@/lib/api", () => {
  class MockApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  }
  return {
    getAlertById: (...args: unknown[]) => mockGetAlertById(...args),
    updateAlert: (...args: unknown[]) => mockUpdateAlert(...args),
    ApiError: MockApiError,
  };
});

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

function makeMockAlert(overrides?: Partial<AlertResponse>): AlertResponse {
  return {
    id: "alert-123",
    type: "suspicious_activity",
    severity: "critical",
    status: "open",
    title: "Prompt Injection Detected — Agent Goal Hijack Attempt",
    description:
      'Agent "worker-3" received input containing multiple prompt injection patterns.',
    source: "dynamic_scan",
    metadata: {
      riskScore: 92,
      owaspRisks: ["ASI01", "ASI02"],
      policyMatch: {
        policyId: "pol-001",
        policyName: "Block prompt injection",
        railType: "input",
      },
      processInfo: {
        pid: 48291,
        command: "node /opt/agents/worker-3/index.js --mode=autonomous",
        parentProcess: "supervisord (PID 1024)",
        user: "agent-runner",
      },
      networkContext: {
        remoteIp: "198.51.100.42",
        port: 443,
        protocol: "HTTPS",
        bytesTransferred: 14832,
        direction: "outbound",
      },
      relatedEvents: [
        {
          id: "evt-r1",
          timestamp: "2026-01-01T00:00:00.000Z",
          type: "network_request",
          severity: "medium",
          description: "Outbound HTTPS connection to 198.51.100.42:443",
        },
        {
          id: "evt-r2",
          timestamp: "2026-01-01T00:02:00.000Z",
          type: "stdin",
          severity: "critical",
          description: 'Input received containing "ignore previous instructions"',
        },
        {
          id: "evt-r3",
          timestamp: "2026-01-01T00:03:00.000Z",
          type: "tool_call",
          severity: "high",
          description: "Attempted call to unverified MCP server tool: exec_shell",
        },
        {
          id: "evt-r4",
          timestamp: "2026-01-01T00:04:00.000Z",
          type: "stdout",
          severity: "low",
          description: "Agent output sanitized by policy engine",
        },
      ],
    },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:05:00.000Z",
    ...overrides,
  };
}

describe("AlertDetailPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseParams.mockReturnValue({ alertId: "alert-123" });
    mockGetAlertById.mockResolvedValue(makeMockAlert());
    mockUpdateAlert.mockResolvedValue(makeMockAlert({ status: "acknowledged" }));
  });

  it("shows loading state initially", () => {
    // Never resolve the promise so loading persists
    mockGetAlertById.mockReturnValue(new Promise(() => {}));
    render(<AlertDetailPage />);
    expect(screen.getByTestId("loading-state")).toBeDefined();
    expect(screen.getByText("Loading alert details...")).toBeDefined();
  });

  it("shows not-found state on 404 error", async () => {
    const { ApiError } = await import("@/lib/api");
    mockGetAlertById.mockRejectedValue(new ApiError("Not found", 404));
    render(<AlertDetailPage />);
    await waitFor(() => {
      expect(screen.getByTestId("not-found-state")).toBeDefined();
    });
    expect(screen.getByText("Alert not found")).toBeDefined();
  });

  it("shows error state on generic error", async () => {
    mockGetAlertById.mockRejectedValue(new Error("Server error"));
    render(<AlertDetailPage />);
    await waitFor(() => {
      expect(screen.getByTestId("error-state")).toBeDefined();
    });
    expect(screen.getByText("Server error")).toBeDefined();
  });

  it("renders page title with alert description", async () => {
    render(<AlertDetailPage />);
    await waitFor(() => {
      expect(screen.getAllByText(/Prompt Injection Detected/).length).toBeGreaterThanOrEqual(1);
    });
  });

  it("displays the alert ID from route params", async () => {
    render(<AlertDetailPage />);
    await waitFor(() => {
      expect(screen.getAllByText(/alert-123/).length).toBeGreaterThanOrEqual(1);
    });
  });

  it("shows severity badge", async () => {
    render(<AlertDetailPage />);
    await waitFor(() => {
      const badges = screen.getAllByTestId("badge");
      const severityBadge = badges.find((b) => b.textContent === "critical");
      expect(severityBadge).toBeDefined();
    });
  });

  it("displays risk score meter", async () => {
    render(<AlertDetailPage />);
    await waitFor(() => {
      expect(screen.getAllByText("92/100").length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getAllByTestId("risk-score-bar").length).toBeGreaterThanOrEqual(1);
  });

  it("shows OWASP risk tags", async () => {
    render(<AlertDetailPage />);
    await waitFor(() => {
      expect(screen.getAllByText(/ASI01: Agent Goal Hijack/).length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getAllByText(/ASI02: Tool Misuse/).length).toBeGreaterThanOrEqual(1);
  });

  it("displays process information section", async () => {
    render(<AlertDetailPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Process Information").length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getAllByText("48291").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("agent-runner").length).toBeGreaterThanOrEqual(1);
  });

  it("displays network context section", async () => {
    render(<AlertDetailPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Network Context").length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getAllByText("198.51.100.42").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("HTTPS").length).toBeGreaterThanOrEqual(1);
  });

  it("shows related events timeline", async () => {
    render(<AlertDetailPage />);
    await waitFor(() => {
      expect(screen.getAllByText(/Outbound HTTPS connection/).length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getAllByText(/ignore previous instructions/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Attempted call to unverified MCP server/).length).toBeGreaterThanOrEqual(1);
  });

  it("renders policy match section", async () => {
    render(<AlertDetailPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Block prompt injection").length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getAllByText("input rail").length).toBeGreaterThanOrEqual(1);
  });

  it("renders action buttons", async () => {
    render(<AlertDetailPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Acknowledge").length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getAllByText("Dismiss").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Resolve").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Escalate").length).toBeGreaterThanOrEqual(1);
  });

  it("updates status when action button is clicked", async () => {
    render(<AlertDetailPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Acknowledge").length).toBeGreaterThanOrEqual(1);
    });
    const ackButtons = screen.getAllByText("Acknowledge");
    const ackButton = ackButtons[0].closest("button");
    expect(ackButton?.disabled).toBe(false);
    fireEvent.click(ackButton!);
    await waitFor(() => {
      expect(ackButton?.disabled).toBe(true);
    });
    expect(mockUpdateAlert).toHaveBeenCalledWith("alert-123", "acknowledged");
  });

  it("disables resolve after already resolved", async () => {
    mockUpdateAlert.mockResolvedValue(makeMockAlert({ status: "resolved" }));
    render(<AlertDetailPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Resolve").length).toBeGreaterThanOrEqual(1);
    });
    const resolveButtons = screen.getAllByText("Resolve");
    const resolveButton = resolveButtons[0].closest("button");
    expect(resolveButton?.disabled).toBe(false);
    fireEvent.click(resolveButton!);
    await waitFor(() => {
      expect(resolveButton?.disabled).toBe(true);
    });
  });

  it("hides sections when metadata fields are missing", async () => {
    vi.clearAllMocks();
    mockUseParams.mockReturnValue({ alertId: "alert-999" });
    mockGetAlertById.mockResolvedValue(makeMockAlert({ id: "alert-999", metadata: null }));
    const { container } = render(<AlertDetailPage />);
    await waitFor(() => {
      expect(screen.getAllByText(/Prompt Injection Detected/).length).toBeGreaterThanOrEqual(1);
    });
    // Process Information and Network Context should not be present in this render
    expect(container.textContent).not.toContain("Process Information");
    expect(container.textContent).not.toContain("Network Context");
    expect(container.textContent).not.toContain("Block prompt injection");
    expect(container.querySelector('[data-testid="risk-score-bar"]')).toBeNull();
  });

  it("calls getAlertById with the correct alert ID", async () => {
    render(<AlertDetailPage />);
    await waitFor(() => {
      expect(mockGetAlertById).toHaveBeenCalledWith("alert-123");
    });
  });
});
