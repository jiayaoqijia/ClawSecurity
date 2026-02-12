import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import PoliciesPage from "./page";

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

describe("PoliciesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders page heading", () => {
    render(<PoliciesPage />);
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.textContent).toBe("Policies");
  });

  it("renders page description", () => {
    render(<PoliciesPage />);
    expect(screen.getAllByText(/Configurable security rails/).length).toBeGreaterThanOrEqual(1);
  });

  it("renders Create Policy button", () => {
    render(<PoliciesPage />);
    expect(screen.getAllByText("Create Policy").length).toBeGreaterThanOrEqual(1);
  });

  it("renders all tabs", () => {
    render(<PoliciesPage />);
    expect(screen.getAllByTestId("tab-policies").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId("tab-templates").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId("tab-coverage").length).toBeGreaterThanOrEqual(1);
  });

  it("displays mock policies in table", () => {
    render(<PoliciesPage />);
    expect(screen.getAllByText("Block prompt injection").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Tool rate limiter").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Restrict dangerous tools").length).toBeGreaterThanOrEqual(1);
  });

  it("displays rail type badges", () => {
    render(<PoliciesPage />);
    const badges = screen.getAllByTestId("badge");
    const inputBadges = badges.filter((b) => b.textContent === "input");
    expect(inputBadges.length).toBeGreaterThan(0);
    const executionBadges = badges.filter((b) => b.textContent === "execution");
    expect(executionBadges.length).toBeGreaterThan(0);
  });

  it("displays OWASP risk badges on policies", () => {
    render(<PoliciesPage />);
    const badges = screen.getAllByTestId("badge");
    const owaspBadges = badges.filter((b) => b.textContent?.startsWith("ASI"));
    expect(owaspBadges.length).toBeGreaterThan(0);
  });

  it("has enable/disable toggle switches", () => {
    render(<PoliciesPage />);
    const toggles = screen.getAllByRole("switch");
    expect(toggles.length).toBeGreaterThanOrEqual(6);
  });

  it("toggles policy enabled state", () => {
    render(<PoliciesPage />);
    const toggles = screen.getAllByRole("switch");
    const firstToggle = toggles[0];
    expect(firstToggle.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(firstToggle);
    expect(firstToggle.getAttribute("aria-checked")).toBe("false");
  });

  it("filters policies by rail type", () => {
    render(<PoliciesPage />);
    const filter = screen.getAllByLabelText("Filter by rail type")[0];
    fireEvent.change(filter, { target: { value: "network" } });
    expect(screen.getAllByText("Block unverified MCP servers").length).toBeGreaterThanOrEqual(1);
  });

  it("opens create form when button clicked", () => {
    render(<PoliciesPage />);
    const createButtons = screen.getAllByText("Create Policy");
    fireEvent.click(createButtons[0]);
    expect(screen.getAllByPlaceholderText("Policy name").length).toBeGreaterThanOrEqual(1);
  });

  it("renders edit and delete buttons for each policy", () => {
    render(<PoliciesPage />);
    const editButtons = screen.getAllByTestId("icon-pencil");
    const deleteButtons = screen.getAllByTestId("icon-trash");
    expect(editButtons.length).toBeGreaterThanOrEqual(6);
    expect(deleteButtons.length).toBeGreaterThanOrEqual(6);
  });

  it("displays template cards", () => {
    render(<PoliciesPage />);
    expect(screen.getAllByText("Block Prompt Injection").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Tool Rate Limiter").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Autonomy Guard").length).toBeGreaterThanOrEqual(1);
  });

  it("shows Use Template buttons", () => {
    render(<PoliciesPage />);
    const useButtons = screen.getAllByText("Use Template");
    expect(useButtons.length).toBeGreaterThanOrEqual(6);
  });

  it("displays OWASP coverage information", () => {
    render(<PoliciesPage />);
    expect(screen.getAllByText(/ASI01: Agent Goal Hijack/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/ASI07: Uncontrolled Autonomy/).length).toBeGreaterThanOrEqual(1);
  });

  it("shows covered and gap badges", () => {
    render(<PoliciesPage />);
    const coveredBadges = screen.getAllByText("Covered");
    const gapBadges = screen.getAllByText("Gap");
    expect(coveredBadges.length).toBeGreaterThan(0);
    expect(gapBadges.length).toBeGreaterThan(0);
  });

  it("shows coverage bar", () => {
    render(<PoliciesPage />);
    expect(screen.getAllByTestId("coverage-bar").length).toBeGreaterThanOrEqual(1);
  });
});
