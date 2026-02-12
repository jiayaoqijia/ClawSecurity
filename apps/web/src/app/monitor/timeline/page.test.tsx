import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";
import TimelinePage from "./page";

const mockGetAlerts = vi.fn();

vi.mock("@/lib/api", () => ({
  getAlerts: (...args: unknown[]) => mockGetAlerts(...args),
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

function buildMockAlerts() {
  const now = new Date().toISOString();
  return [
    {
      id: "alert-1",
      type: "prompt_injection",
      severity: "critical",
      title: "Prompt Injection",
      description: "Detected prompt injection pattern",
      source: "scanner",
      status: "open",
      metadata: {
        agentId: "worker-1",
        owaspRisk: "ASI01",
        pid: 48291,
        command: "node /opt/agents/worker-1/index.js",
      },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "alert-2",
      type: "tool_call_blocked",
      severity: "high",
      title: "Tool Call Blocked",
      description: "Blocked shell command via unverified MCP server",
      source: "scanner",
      status: "open",
      metadata: {
        agentId: "worker-1",
        owaspRisk: "ASI02",
        pid: 48291,
        command: "node /opt/agents/worker-1/index.js",
        remoteIp: "198.51.100.42",
        port: 443,
      },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "alert-3",
      type: "data_exfiltration",
      severity: "medium",
      title: "Data Exfiltration",
      description: "Agent output contained potential API key pattern",
      source: "scanner",
      status: "open",
      metadata: {
        agentId: "worker-2",
        owaspRisk: "ASI10",
      },
      createdAt: now,
      updatedAt: now,
    },
  ];
}

describe("TimelinePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAlerts.mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
  });

  it("renders page title", async () => {
    await act(async () => {
      render(<TimelinePage />);
    });
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.textContent).toBe("Timeline");
  });

  it("renders time range buttons", async () => {
    await act(async () => {
      render(<TimelinePage />);
    });
    expect(screen.getAllByText("1h").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("6h").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("24h").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("7d").length).toBeGreaterThanOrEqual(1);
  });

  it("renders agent filter dropdown", async () => {
    await act(async () => {
      render(<TimelinePage />);
    });
    const agentFilter = screen.getAllByLabelText("Filter by agent")[0];
    expect(agentFilter).toBeDefined();
  });

  it("renders severity filter checkboxes", async () => {
    await act(async () => {
      render(<TimelinePage />);
    });
    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes.length).toBeGreaterThanOrEqual(5);
  });

  it("shows loading state while fetching", () => {
    mockGetAlerts.mockReturnValue(new Promise(() => {})); // never resolves
    render(<TimelinePage />);
    expect(screen.getByText("Loading events...")).toBeDefined();
  });

  it("shows empty state when API returns empty array", async () => {
    mockGetAlerts.mockResolvedValue([]);
    await act(async () => {
      render(<TimelinePage />);
    });
    expect(screen.getAllByText(/No events found/).length).toBeGreaterThanOrEqual(1);
  });

  it("shows empty state when API errors", async () => {
    mockGetAlerts.mockRejectedValue(new Error("Network error"));
    await act(async () => {
      render(<TimelinePage />);
    });
    expect(screen.getAllByText(/No events found/).length).toBeGreaterThanOrEqual(1);
  });

  it("renders events from API data", async () => {
    mockGetAlerts.mockResolvedValue(buildMockAlerts());
    await act(async () => {
      render(<TimelinePage />);
    });
    // Use 7d range to ensure all events show (timestamps are "now" so 24h works too)
    await act(async () => {
      fireEvent.click(screen.getAllByText("7d")[0]);
    });
    // Events should be grouped by agent
    expect(screen.getAllByText("worker-1").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("worker-2").length).toBeGreaterThanOrEqual(1);
    // Descriptions should appear
    expect(screen.getAllByText("Detected prompt injection pattern").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Blocked shell command/).length).toBeGreaterThanOrEqual(1);
  });

  it("shows severity badges on events from API", async () => {
    mockGetAlerts.mockResolvedValue(buildMockAlerts());
    await act(async () => {
      render(<TimelinePage />);
    });
    const badges = screen.getAllByTestId("badge");
    const criticalBadges = badges.filter((b) => b.textContent === "critical");
    expect(criticalBadges.length).toBeGreaterThan(0);
  });

  it("shows OWASP risk tags from API data", async () => {
    mockGetAlerts.mockResolvedValue(buildMockAlerts());
    await act(async () => {
      render(<TimelinePage />);
    });
    expect(screen.getAllByText(/ASI01: Agent Goal Hijack/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/ASI02: Tool Misuse/).length).toBeGreaterThanOrEqual(1);
  });

  it("shows event type badges from API data", async () => {
    mockGetAlerts.mockResolvedValue(buildMockAlerts());
    await act(async () => {
      render(<TimelinePage />);
    });
    const badges = screen.getAllByTestId("badge");
    const eventBadges = badges.filter((b) => b.textContent === "prompt_injection");
    expect(eventBadges.length).toBeGreaterThan(0);
  });

  it("expands event details on click", async () => {
    mockGetAlerts.mockResolvedValue(buildMockAlerts());
    await act(async () => {
      render(<TimelinePage />);
    });
    const firstEvent = screen.getAllByTestId("event-alert-1")[0];
    await act(async () => {
      fireEvent.click(firstEvent);
    });
    expect(screen.getAllByText("PID: 48291").length).toBeGreaterThanOrEqual(1);
  });

  it("shows network info when expanded", async () => {
    mockGetAlerts.mockResolvedValue(buildMockAlerts());
    await act(async () => {
      render(<TimelinePage />);
    });
    const networkEvent = screen.getAllByTestId("event-alert-2")[0];
    await act(async () => {
      fireEvent.click(networkEvent);
    });
    expect(screen.getAllByText("IP: 198.51.100.42").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Port: 443").length).toBeGreaterThanOrEqual(1);
  });

  it("filters events by time range", async () => {
    mockGetAlerts.mockResolvedValue([]);
    await act(async () => {
      render(<TimelinePage />);
    });
    await act(async () => {
      fireEvent.click(screen.getAllByText("1h")[0]);
    });
    expect(screen.getAllByText(/Showing.*events in last 1h/).length).toBeGreaterThanOrEqual(1);
  });

  it("filters events by agent", async () => {
    mockGetAlerts.mockResolvedValue(buildMockAlerts());
    await act(async () => {
      render(<TimelinePage />);
    });
    await act(async () => {
      fireEvent.click(screen.getAllByText("7d")[0]);
    });
    const agentFilter = screen.getAllByLabelText("Filter by agent")[0];
    await act(async () => {
      fireEvent.change(agentFilter, { target: { value: "worker-1" } });
    });
    expect(screen.getAllByText("worker-1").length).toBeGreaterThanOrEqual(1);
  });

  it("filters events by severity checkbox", async () => {
    mockGetAlerts.mockResolvedValue(buildMockAlerts());
    const { container } = await act(async () => render(<TimelinePage />));
    // alert-2 is the "high" severity event; it should be visible initially
    const beforeHighEvents = container.querySelectorAll('[data-testid="event-alert-2"]');
    expect(beforeHighEvents.length).toBeGreaterThan(0);
    const checkboxes = screen.getAllByRole("checkbox");
    // Uncheck the "high" severity checkbox (index 1: critical=0, high=1)
    await act(async () => {
      fireEvent.click(checkboxes[1]);
    });
    // After unchecking "high", the high-severity event should disappear
    const afterHighEvents = container.querySelectorAll('[data-testid="event-alert-2"]');
    expect(afterHighEvents.length).toBe(0);
  });

  it("shows event count per agent group", async () => {
    mockGetAlerts.mockResolvedValue(buildMockAlerts());
    await act(async () => {
      render(<TimelinePage />);
    });
    const badges = screen.getAllByTestId("badge");
    const countBadges = badges.filter((b) => b.textContent?.includes("event"));
    expect(countBadges.length).toBeGreaterThan(0);
  });

  it("shows no events message when all severities unchecked", async () => {
    mockGetAlerts.mockResolvedValue(buildMockAlerts());
    await act(async () => {
      render(<TimelinePage />);
    });
    const checkboxes = screen.getAllByRole("checkbox");
    await act(async () => {
      checkboxes.forEach((cb) => fireEvent.click(cb));
    });
    expect(screen.getAllByText(/No events found/).length).toBeGreaterThanOrEqual(1);
  });

  it("calls getAlerts with limit 100", async () => {
    mockGetAlerts.mockResolvedValue([]);
    await act(async () => {
      render(<TimelinePage />);
    });
    expect(mockGetAlerts).toHaveBeenCalledWith({ limit: 100 });
  });
});
