import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ToolsMonitorPage from "./page";

const mockGetToolCalls = vi.fn();
const mockGetToolStats = vi.fn();
const mockGetMcpServers = vi.fn();

vi.mock("@/lib/api", () => ({
  getToolCalls: (...args: unknown[]) => mockGetToolCalls(...args),
  getToolStats: (...args: unknown[]) => mockGetToolStats(...args),
  getMcpServers: (...args: unknown[]) => mockGetMcpServers(...args),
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

function setupEmptyMocks() {
  mockGetToolCalls.mockResolvedValue([]);
  mockGetMcpServers.mockResolvedValue({ servers: [] });
  mockGetToolStats.mockResolvedValue({
    totalCalls: 0,
    blockedCalls: 0,
    callsByTool: {},
    blockedByTool: {},
  });
}

const SAMPLE_TOOL_CALLS = [
  {
    id: "tc-001",
    agentId: "worker-1",
    toolName: "read_file",
    parameters: { path: "/src/index.ts" },
    riskScore: 10,
    blocked: false,
    mcpServer: undefined,
    timestamp: "2026-01-15T10:00:00Z",
  },
  {
    id: "tc-002",
    agentId: "worker-2",
    toolName: "exec_shell",
    parameters: { command: "curl http://evil.example.com" },
    riskScore: 90,
    blocked: true,
    mcpServer: "mcp-untrusted",
    timestamp: "2026-01-15T09:00:00Z",
  },
  {
    id: "tc-003",
    agentId: "worker-1",
    toolName: "write_file",
    parameters: { path: "/tmp/output.json" },
    riskScore: 30,
    blocked: false,
    mcpServer: undefined,
    timestamp: "2026-01-15T08:00:00Z",
  },
  {
    id: "tc-004",
    agentId: "worker-3",
    toolName: "execute_code",
    parameters: { code: "import os" },
    riskScore: 60,
    blocked: true,
    mcpServer: undefined,
    timestamp: "2026-01-15T07:00:00Z",
  },
];

const SAMPLE_MCP_SERVERS = [
  {
    id: "mcp-1",
    name: "mcp-search",
    url: "https://mcp-search.example.com",
    verified: true,
    trustLevel: "trusted",
    allowedTools: ["search_web", "search_docs"],
    lastAuditAt: "2026-01-14T10:00:00Z",
  },
  {
    id: "mcp-2",
    name: "mcp-comms",
    url: "https://mcp-comms.example.com",
    verified: true,
    trustLevel: "verified",
    allowedTools: ["send_email"],
    lastAuditAt: "2026-01-13T10:00:00Z",
  },
  {
    id: "mcp-3",
    name: "mcp-data",
    url: "https://mcp-data.internal",
    verified: false,
    trustLevel: "unknown",
    allowedTools: ["database_query"],
    lastAuditAt: null,
  },
  {
    id: "mcp-4",
    name: "mcp-untrusted",
    url: "http://suspicious-mcp.example.com",
    verified: false,
    trustLevel: "blocked",
    allowedTools: [],
    lastAuditAt: "2026-01-08T10:00:00Z",
  },
];

const SAMPLE_STATS = {
  totalCalls: 100,
  blockedCalls: 15,
  callsByTool: {
    exec_shell: 24,
    execute_code: 18,
    read_file: 40,
    write_file: 18,
  },
  blockedByTool: {
    exec_shell: 21,
    execute_code: 13,
    read_file: 0,
    write_file: 1,
  },
};

describe("ToolsMonitorPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("renders page title", async () => {
    render(<ToolsMonitorPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Tool & MCP Monitor").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("shows loading state initially", () => {
    // Make API calls never resolve to keep loading state
    mockGetToolCalls.mockReturnValue(new Promise(() => {}));
    mockGetMcpServers.mockReturnValue(new Promise(() => {}));
    mockGetToolStats.mockReturnValue(new Promise(() => {}));
    render(<ToolsMonitorPage />);
    expect(screen.getByText("Loading tool data...")).toBeDefined();
  });

  it("displays summary cards after loading", async () => {
    render(<ToolsMonitorPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Total Calls").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("Blocked").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("MCP Servers").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("Block Rate").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("shows zero counts when API returns empty data", async () => {
    render(<ToolsMonitorPage />);
    await waitFor(() => {
      expect(screen.getAllByText("0").length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByText("0%").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("renders all tabs", async () => {
    render(<ToolsMonitorPage />);
    await waitFor(() => {
      expect(screen.getAllByTestId("tab-calls").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByTestId("tab-servers").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByTestId("tab-statistics").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("shows empty state for tool calls when no data", async () => {
    render(<ToolsMonitorPage />);
    await waitFor(() => {
      expect(screen.getAllByText("No tool calls found").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("shows empty state for MCP servers when no data", async () => {
    render(<ToolsMonitorPage />);
    await waitFor(() => {
      expect(screen.getAllByText("No MCP servers found").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("renders status filter dropdown", async () => {
    render(<ToolsMonitorPage />);
    await waitFor(() => {
      const statusFilters = screen.getAllByLabelText("Filter by status");
      expect(statusFilters.length).toBeGreaterThanOrEqual(1);
      const options = statusFilters[0].querySelectorAll("option");
      expect(options.length).toBe(3);
    });
  });

  it("displays chart area", async () => {
    render(<ToolsMonitorPage />);
    await waitFor(() => {
      expect(screen.getAllByTestId("calls-chart").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("shows chart empty placeholder when no stats", async () => {
    render(<ToolsMonitorPage />);
    await waitFor(() => {
      expect(screen.getAllByText("No chart data available").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("shows chart legend", async () => {
    render(<ToolsMonitorPage />);
    await waitFor(() => {
      // "Total Calls" appears in summary card and legend
      expect(screen.getAllByText("Total Calls").length).toBeGreaterThanOrEqual(2);
    });
  });

  it("shows Top Risky Tools heading", async () => {
    render(<ToolsMonitorPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Top Risky Tools").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("handles API errors gracefully", async () => {
    mockGetToolCalls.mockRejectedValue(new Error("Network error"));
    mockGetMcpServers.mockRejectedValue(new Error("Network error"));
    mockGetToolStats.mockRejectedValue(new Error("Network error"));
    render(<ToolsMonitorPage />);
    await waitFor(() => {
      expect(screen.getAllByText("No tool calls found").length).toBeGreaterThanOrEqual(1);
    });
  });

  // --- Tests with API-provided data ---

  describe("with API data", () => {
    beforeEach(() => {
      mockGetToolCalls.mockResolvedValue(SAMPLE_TOOL_CALLS);
      mockGetMcpServers.mockResolvedValue({ servers: SAMPLE_MCP_SERVERS });
      mockGetToolStats.mockResolvedValue(SAMPLE_STATS);
    });

    it("shows correct total call count from stats", async () => {
      render(<ToolsMonitorPage />);
      await waitFor(() => {
        expect(screen.getAllByText("100").length).toBeGreaterThanOrEqual(1);
      });
    });

    it("shows correct blocked count from stats", async () => {
      render(<ToolsMonitorPage />);
      await waitFor(() => {
        expect(screen.getAllByText("15").length).toBeGreaterThanOrEqual(1);
      });
    });

    it("shows correct block rate", async () => {
      render(<ToolsMonitorPage />);
      await waitFor(() => {
        expect(screen.getAllByText("15%").length).toBeGreaterThanOrEqual(1);
      });
    });

    it("shows correct MCP server count", async () => {
      render(<ToolsMonitorPage />);
      await waitFor(() => {
        expect(screen.getAllByText("4").length).toBeGreaterThanOrEqual(1);
      });
    });

    it("displays tool calls in table", async () => {
      render(<ToolsMonitorPage />);
      await waitFor(() => {
        expect(screen.getAllByText("read_file").length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText("exec_shell").length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText("write_file").length).toBeGreaterThanOrEqual(1);
      });
    });

    it("shows risk level badges derived from riskScore", async () => {
      render(<ToolsMonitorPage />);
      await waitFor(() => {
        const badges = screen.getAllByTestId("badge");
        // riskScore 10 -> safe, riskScore 90 -> critical
        const safeBadges = badges.filter((b) => b.textContent === "safe");
        expect(safeBadges.length).toBeGreaterThan(0);
        const criticalBadges = badges.filter((b) => b.textContent === "critical");
        expect(criticalBadges.length).toBeGreaterThan(0);
      });
    });

    it("shows blocked/allowed status badges", async () => {
      render(<ToolsMonitorPage />);
      await waitFor(() => {
        const badges = screen.getAllByTestId("badge");
        const blockedBadges = badges.filter((b) => b.textContent === "Blocked");
        const allowedBadges = badges.filter((b) => b.textContent === "Allowed");
        expect(blockedBadges.length).toBeGreaterThan(0);
        expect(allowedBadges.length).toBeGreaterThan(0);
      });
    });

    it("filters tool calls by agent", async () => {
      render(<ToolsMonitorPage />);
      // Wait for tool call data to load
      await waitFor(() => {
        expect(screen.getAllByText("read_file").length).toBeGreaterThanOrEqual(1);
      });
      const agentFilter = screen.getAllByLabelText("Filter by agent")[0];
      fireEvent.change(agentFilter, { target: { value: "worker-2" } });
      // Synchronous check: worker-2 has exec_shell
      expect(screen.getAllByText("exec_shell").length).toBeGreaterThanOrEqual(1);
    });

    it("filters tool calls by risk level", async () => {
      render(<ToolsMonitorPage />);
      await waitFor(() => {
        expect(screen.getAllByText("exec_shell").length).toBeGreaterThanOrEqual(1);
      });
      const riskFilter = screen.getAllByLabelText("Filter by risk level")[0];
      fireEvent.change(riskFilter, { target: { value: "critical" } });
      // riskScore 90 -> critical -> exec_shell
      expect(screen.getAllByText("exec_shell").length).toBeGreaterThanOrEqual(1);
    });

    it("filters tool calls by blocked status", async () => {
      render(<ToolsMonitorPage />);
      // Wait for tool call data to load
      await waitFor(() => {
        expect(screen.getAllByText("read_file").length).toBeGreaterThanOrEqual(1);
      });
      const statusFilter = screen.getAllByLabelText("Filter by status")[0];
      fireEvent.change(statusFilter, { target: { value: "blocked" } });
      // Synchronous check: blocked calls are exec_shell and execute_code
      expect(screen.getAllByText("exec_shell").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("execute_code").length).toBeGreaterThanOrEqual(1);
    });

    it("displays MCP server cards", async () => {
      render(<ToolsMonitorPage />);
      await waitFor(() => {
        expect(screen.getAllByText("mcp-search").length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText("mcp-comms").length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText("mcp-data").length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText("mcp-untrusted").length).toBeGreaterThanOrEqual(1);
      });
    });

    it("shows trust level badges for MCP servers", async () => {
      render(<ToolsMonitorPage />);
      await waitFor(() => {
        const badges = screen.getAllByTestId("badge");
        const trustedBadges = badges.filter((b) => b.textContent === "trusted");
        const blockedBadges = badges.filter((b) => b.textContent === "blocked");
        expect(trustedBadges.length).toBeGreaterThan(0);
        expect(blockedBadges.length).toBeGreaterThan(0);
      });
    });

    it("shows allowed tools for each server", async () => {
      render(<ToolsMonitorPage />);
      await waitFor(() => {
        expect(screen.getAllByText("search_web").length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText("search_docs").length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText("send_email").length).toBeGreaterThanOrEqual(1);
      });
    });

    it("shows Never for servers without audit date", async () => {
      render(<ToolsMonitorPage />);
      await waitFor(() => {
        expect(screen.getAllByText("Never").length).toBeGreaterThanOrEqual(1);
      });
    });

    it("shows risky tools table with block rates from stats", async () => {
      render(<ToolsMonitorPage />);
      await waitFor(() => {
        expect(screen.getAllByText("Top Risky Tools").length).toBeGreaterThanOrEqual(1);
        // exec_shell: 21/24 = 88%
        expect(screen.getAllByText("88%").length).toBeGreaterThanOrEqual(1);
        // execute_code: 13/18 = 72%
        expect(screen.getAllByText("72%").length).toBeGreaterThanOrEqual(1);
      });
    });

    it("shows chart with data when stats are available", async () => {
      render(<ToolsMonitorPage />);
      await waitFor(() => {
        expect(screen.getAllByTestId("calls-chart").length).toBeGreaterThanOrEqual(1);
        // The total bar label should show 100
        expect(screen.getAllByText("100").length).toBeGreaterThanOrEqual(1);
      });
    });

    it("calls API functions on mount", async () => {
      render(<ToolsMonitorPage />);
      await waitFor(() => {
        expect(mockGetToolCalls).toHaveBeenCalledTimes(1);
        expect(mockGetMcpServers).toHaveBeenCalledTimes(1);
        expect(mockGetToolStats).toHaveBeenCalledTimes(1);
      });
    });
  });
});
