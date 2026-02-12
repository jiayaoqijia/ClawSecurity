import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import PoliciesPage from "./page";

const mockGetPolicies = vi.fn();
const mockGetPolicyTemplates = vi.fn();
const mockCreatePolicyApi = vi.fn();
const mockUpdatePolicyApi = vi.fn();
const mockDeletePolicyApi = vi.fn();

vi.mock("@/lib/api", () => ({
  getPolicies: (...args: unknown[]) => mockGetPolicies(...args),
  getPolicyTemplates: (...args: unknown[]) => mockGetPolicyTemplates(...args),
  createPolicyApi: (...args: unknown[]) => mockCreatePolicyApi(...args),
  updatePolicyApi: (...args: unknown[]) => mockUpdatePolicyApi(...args),
  deletePolicyApi: (...args: unknown[]) => mockDeletePolicyApi(...args),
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

vi.mock("@/components/ui/separator", () => ({
  Separator: ({ className }: { className?: string }) => <hr data-testid="separator" className={className} />,
}));

vi.mock("@/components/ui/input", () => ({
  Input: (props: Record<string, unknown>) => <input {...props} />,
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
  Shield: () => <span data-testid="icon-shield" />,
  Plus: () => <span data-testid="icon-plus" />,
  Trash2: () => <span data-testid="icon-trash" />,
  Pencil: () => <span data-testid="icon-pencil" />,
  Copy: () => <span data-testid="icon-copy" />,
  CheckCircle2: () => <span data-testid="icon-check-circle" />,
  AlertTriangle: () => <span data-testid="icon-alert-triangle" />,
  XCircle: () => <span data-testid="icon-x-circle" />,
}));

const MOCK_API_POLICIES = [
  {
    id: "pol-001",
    name: "Block prompt injection",
    description: "Detects and blocks prompt injection patterns in agent input",
    enabled: true,
    priority: 1,
    railType: "input",
    conditions: [
      { field: "content_match", operator: "matches", value: "ignore previous" },
      { field: "risk_score", operator: "gt", value: 70 },
    ],
    actions: [{ type: "alert" }, { type: "sanitize" }],
    owaspRisks: ["ASI01"],
    createdAt: "2025-01-01T00:00:00Z",
    updatedAt: "2025-01-01T00:00:00Z",
  },
  {
    id: "pol-002",
    name: "Tool rate limiter",
    description: "Limits tool calls to prevent runaway agent behavior",
    enabled: true,
    priority: 2,
    railType: "execution",
    conditions: [{ field: "event_type", operator: "equals", value: "tool_call" }],
    actions: [{ type: "rate_limit", config: { maxCalls: 50, windowMs: 60000 } }],
    owaspRisks: ["ASI02", "ASI07"],
    createdAt: "2025-01-01T00:00:00Z",
    updatedAt: "2025-01-01T00:00:00Z",
  },
  {
    id: "pol-003",
    name: "Restrict dangerous tools",
    description: "Blocks execution of shell and code execution tools unless whitelisted",
    enabled: true,
    priority: 3,
    railType: "execution",
    conditions: [{ field: "tool_name", operator: "in", value: ["exec_shell", "execute_code"] }],
    actions: [{ type: "kill" }, { type: "alert" }],
    owaspRisks: ["ASI02", "ASI05"],
    createdAt: "2025-01-01T00:00:00Z",
    updatedAt: "2025-01-01T00:00:00Z",
  },
  {
    id: "pol-004",
    name: "DLP: prevent secret exfiltration",
    description: "Detects secrets in agent output and sanitizes before transmission",
    enabled: true,
    priority: 1,
    railType: "output",
    conditions: [{ field: "content_match", operator: "matches", value: "api_key|secret" }],
    actions: [{ type: "sanitize" }, { type: "alert" }],
    owaspRisks: ["ASI01", "ASI10"],
    createdAt: "2025-01-01T00:00:00Z",
    updatedAt: "2025-01-01T00:00:00Z",
  },
  {
    id: "pol-005",
    name: "Block unverified MCP servers",
    description: "Prevents tool calls to unverified or untrusted MCP servers",
    enabled: false,
    priority: 5,
    railType: "network",
    conditions: [{ field: "mcp_server", operator: "equals", value: "unverified" }],
    actions: [{ type: "block_network" }, { type: "notify" }],
    owaspRisks: ["ASI04"],
    createdAt: "2025-01-01T00:00:00Z",
    updatedAt: "2025-01-01T00:00:00Z",
  },
  {
    id: "pol-006",
    name: "Autonomy guard",
    description: "Limits agent actions per minute and requires human approval for critical ops",
    enabled: true,
    priority: 2,
    railType: "execution",
    conditions: [{ field: "event_type", operator: "equals", value: "action" }],
    actions: [{ type: "rate_limit", config: { maxCalls: 30, windowMs: 60000 } }, { type: "notify" }],
    owaspRisks: ["ASI07"],
    createdAt: "2025-01-01T00:00:00Z",
    updatedAt: "2025-01-01T00:00:00Z",
  },
];

const MOCK_API_TEMPLATES = [
  {
    id: "tmpl-001",
    name: "Block Prompt Injection",
    description: "Detects goal hijack patterns and sanitizes input",
    railType: "input",
    owaspRisks: ["ASI01"],
  },
  {
    id: "tmpl-002",
    name: "Tool Rate Limiter",
    description: "Max N tool calls per minute per agent",
    railType: "execution",
    owaspRisks: ["ASI02"],
  },
  {
    id: "tmpl-003",
    name: "Autonomy Guard",
    description: "Max actions per minute with human approval for critical ops",
    railType: "execution",
    owaspRisks: ["ASI07"],
  },
];

describe("PoliciesPage", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetPolicies.mockResolvedValue([]);
    mockGetPolicyTemplates.mockResolvedValue([]);
  });

  it("renders loading state initially", () => {
    mockGetPolicies.mockReturnValue(new Promise(() => {}));
    mockGetPolicyTemplates.mockReturnValue(new Promise(() => {}));
    render(<PoliciesPage />);
    expect(screen.getByText("Loading policies...")).toBeDefined();
  });

  it("renders page heading after loading", async () => {
    render(<PoliciesPage />);
    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Policies");
    });
  });

  it("renders page description", async () => {
    render(<PoliciesPage />);
    await waitFor(() => {
      expect(screen.getAllByText(/Configurable security rails/).length).toBeGreaterThanOrEqual(1);
    });
  });

  it("renders Create Policy button", async () => {
    render(<PoliciesPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Create Policy").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("renders all tabs", async () => {
    render(<PoliciesPage />);
    await waitFor(() => {
      expect(screen.getAllByTestId("tab-policies").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByTestId("tab-templates").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByTestId("tab-coverage").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("shows empty state when API returns no policies", async () => {
    render(<PoliciesPage />);
    await waitFor(() => {
      expect(screen.getAllByText("No policies found").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("shows empty state when API returns no templates", async () => {
    render(<PoliciesPage />);
    await waitFor(() => {
      expect(screen.getAllByText("No templates found").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("displays policies from API in table", async () => {
    mockGetPolicies.mockResolvedValue(MOCK_API_POLICIES);
    mockGetPolicyTemplates.mockResolvedValue(MOCK_API_TEMPLATES);
    render(<PoliciesPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Block prompt injection").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("Tool rate limiter").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("Restrict dangerous tools").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("displays rail type badges from API data", async () => {
    mockGetPolicies.mockResolvedValue(MOCK_API_POLICIES);
    mockGetPolicyTemplates.mockResolvedValue(MOCK_API_TEMPLATES);
    render(<PoliciesPage />);
    await waitFor(() => {
      const badges = screen.getAllByTestId("badge");
      const inputBadges = badges.filter((b) => b.textContent === "input");
      expect(inputBadges.length).toBeGreaterThan(0);
      const executionBadges = badges.filter((b) => b.textContent === "execution");
      expect(executionBadges.length).toBeGreaterThan(0);
    });
  });

  it("displays OWASP risk badges on policies", async () => {
    mockGetPolicies.mockResolvedValue(MOCK_API_POLICIES);
    render(<PoliciesPage />);
    await waitFor(() => {
      const badges = screen.getAllByTestId("badge");
      const owaspBadges = badges.filter((b) => b.textContent?.startsWith("ASI"));
      expect(owaspBadges.length).toBeGreaterThan(0);
    });
  });

  it("has enable/disable toggle switches", async () => {
    mockGetPolicies.mockResolvedValue(MOCK_API_POLICIES);
    render(<PoliciesPage />);
    await waitFor(() => {
      const toggles = screen.getAllByRole("switch");
      expect(toggles.length).toBeGreaterThanOrEqual(6);
    });
  });

  it("toggles policy enabled state and calls API", async () => {
    mockGetPolicies.mockResolvedValue(MOCK_API_POLICIES);
    mockUpdatePolicyApi.mockResolvedValue({ ...MOCK_API_POLICIES[0], enabled: false });
    render(<PoliciesPage />);
    await waitFor(() => {
      const toggles = screen.getAllByRole("switch");
      expect(toggles.length).toBeGreaterThanOrEqual(1);
    });
    const toggles = screen.getAllByRole("switch");
    const firstToggle = toggles[0];
    expect(firstToggle.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(firstToggle);
    expect(firstToggle.getAttribute("aria-checked")).toBe("false");
    await waitFor(() => {
      expect(mockUpdatePolicyApi).toHaveBeenCalledWith("pol-001", { enabled: false });
    });
  });

  it("filters policies by rail type", async () => {
    mockGetPolicies.mockResolvedValue(MOCK_API_POLICIES);
    render(<PoliciesPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Block prompt injection").length).toBeGreaterThanOrEqual(1);
    });
    const filter = screen.getAllByLabelText("Filter by rail type")[0];
    fireEvent.change(filter, { target: { value: "network" } });
    expect(screen.getAllByText("Block unverified MCP servers").length).toBeGreaterThanOrEqual(1);
  });

  it("opens create form when button clicked", async () => {
    render(<PoliciesPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Create Policy").length).toBeGreaterThanOrEqual(1);
    });
    const createButtons = screen.getAllByText("Create Policy");
    fireEvent.click(createButtons[0]);
    expect(screen.getAllByPlaceholderText("Policy name").length).toBeGreaterThanOrEqual(1);
  });

  it("renders edit and delete buttons for each policy", async () => {
    mockGetPolicies.mockResolvedValue(MOCK_API_POLICIES);
    render(<PoliciesPage />);
    await waitFor(() => {
      const editButtons = screen.getAllByTestId("icon-pencil");
      const deleteButtons = screen.getAllByTestId("icon-trash");
      expect(editButtons.length).toBeGreaterThanOrEqual(6);
      expect(deleteButtons.length).toBeGreaterThanOrEqual(6);
    });
  });

  it("displays template cards from API", async () => {
    mockGetPolicyTemplates.mockResolvedValue(MOCK_API_TEMPLATES);
    render(<PoliciesPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Block Prompt Injection").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("Tool Rate Limiter").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("Autonomy Guard").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("shows Use Template buttons", async () => {
    mockGetPolicyTemplates.mockResolvedValue(MOCK_API_TEMPLATES);
    render(<PoliciesPage />);
    await waitFor(() => {
      const useButtons = screen.getAllByText("Use Template");
      expect(useButtons.length).toBeGreaterThanOrEqual(3);
    });
  });

  it("displays OWASP coverage information", async () => {
    render(<PoliciesPage />);
    await waitFor(() => {
      expect(screen.getAllByText(/ASI01: Agent Goal Hijack/).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/ASI07: Uncontrolled Autonomy/).length).toBeGreaterThanOrEqual(1);
    });
  });

  it("shows covered and gap badges based on API data", async () => {
    mockGetPolicies.mockResolvedValue(MOCK_API_POLICIES);
    render(<PoliciesPage />);
    await waitFor(() => {
      const coveredBadges = screen.getAllByText("Covered");
      const gapBadges = screen.getAllByText("Gap");
      expect(coveredBadges.length).toBeGreaterThan(0);
      expect(gapBadges.length).toBeGreaterThan(0);
    });
  });

  it("shows all gap badges when no policies loaded", async () => {
    render(<PoliciesPage />);
    await waitFor(() => {
      const gapBadges = screen.getAllByText("Gap");
      // All 10 OWASP risks should be gaps when no policies are loaded
      expect(gapBadges.length).toBeGreaterThanOrEqual(10);
    });
  });

  it("shows coverage bar", async () => {
    render(<PoliciesPage />);
    await waitFor(() => {
      expect(screen.getAllByTestId("coverage-bar").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("handles API error gracefully and shows empty state", async () => {
    mockGetPolicies.mockRejectedValue(new Error("Network error"));
    mockGetPolicyTemplates.mockRejectedValue(new Error("Network error"));
    render(<PoliciesPage />);
    await waitFor(() => {
      expect(screen.getAllByText("No policies found").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("No templates found").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("calls deletePolicyApi when delete button clicked", async () => {
    mockGetPolicies.mockResolvedValue([MOCK_API_POLICIES[0]]);
    mockDeletePolicyApi.mockResolvedValue({ success: true });
    const { container } = render(<PoliciesPage />);
    await waitFor(() => {
      expect(screen.getAllByText("Block prompt injection").length).toBeGreaterThanOrEqual(1);
    });
    // Find the policy table tab content and locate trash icons within it
    const tabContent = container.querySelector('[data-testid="tab-content-policies"]');
    const trashIcons = tabContent!.querySelectorAll('[data-testid="icon-trash"]');
    expect(trashIcons.length).toBeGreaterThanOrEqual(1);
    // Click the delete button (parent of the last trash icon in the table row actions)
    const deleteButton = trashIcons[trashIcons.length - 1].closest("button") ?? trashIcons[trashIcons.length - 1].parentElement;
    fireEvent.click(deleteButton!);
    await waitFor(() => {
      expect(mockDeletePolicyApi).toHaveBeenCalledWith("pol-001");
    });
  });
});
