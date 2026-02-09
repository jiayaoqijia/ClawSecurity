import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import BillingPage from "./page";

const mockUseBillingStats = vi.fn();
const mockUseBillingHistory = vi.fn();

vi.mock("@/lib/hooks/use-billing", () => ({
  useBillingStats: (...args: unknown[]) => mockUseBillingStats(...args),
  useBillingHistory: (...args: unknown[]) => mockUseBillingHistory(...args),
}));

vi.mock("@/lib/utils", () => ({
  cn: (...inputs: string[]) => inputs.filter(Boolean).join(" "),
}));

vi.mock("@/components/ui/card", () => ({
  Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardContent: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CardHeader: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CardTitle: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <h2 className={className}>{children}</h2>,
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

vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    ...props
  }: {
    children: React.ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    variant?: string;
    size?: string;
    className?: string;
  }) => <button {...props}>{children}</button>,
}));

vi.mock("@/components/ui/separator", () => ({
  Separator: () => <hr />,
}));

vi.mock("@/components/ui/skeleton", () => ({
  Skeleton: ({ className }: { className?: string }) => (
    <div data-testid="skeleton" className={className} />
  ),
}));

vi.mock("@/components/ui/tabs", () => ({
  Tabs: ({
    children,
    onValueChange,
  }: {
    children: React.ReactNode;
    value?: string;
    onValueChange?: (v: string) => void;
  }) => (
    <div data-testid="tabs" data-onvaluechange={onValueChange ? "yes" : "no"}>
      {children}
    </div>
  ),
  TabsList: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  TabsTrigger: ({
    children,
    value,
  }: {
    children: React.ReactNode;
    value: string;
  }) => <button data-value={value}>{children}</button>,
}));

vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DropdownMenuItem: ({
    children,
    onClick,
  }: {
    children: React.ReactNode;
    onClick?: () => void;
  }) => <button onClick={onClick}>{children}</button>,
  DropdownMenuTrigger: ({
    children,
  }: {
    children: React.ReactNode;
    asChild?: boolean;
  }) => <div>{children}</div>,
}));

vi.mock("lucide-react", () => ({
  CreditCard: () => <span data-testid="icon-credit-card" />,
  Wallet: () => <span data-testid="icon-wallet" />,
  Receipt: () => <span data-testid="icon-receipt" />,
  Download: () => <span data-testid="icon-download" />,
  Filter: () => <span data-testid="icon-filter" />,
}));

describe("BillingPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders billing heading", () => {
    mockUseBillingStats.mockReturnValue({
      stats: null,
      isLoading: false,
    });
    mockUseBillingHistory.mockReturnValue({
      history: [],
      isLoading: false,
    });
    render(<BillingPage />);
    expect(screen.getAllByText("Billing").length).toBeGreaterThanOrEqual(1);
  });

  it("shows loading skeletons when stats are loading", () => {
    mockUseBillingStats.mockReturnValue({
      stats: null,
      isLoading: true,
    });
    mockUseBillingHistory.mockReturnValue({
      history: [],
      isLoading: true,
    });
    render(<BillingPage />);
    const skeletons = screen.getAllByTestId("skeleton");
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("renders billing stats when loaded", () => {
    mockUseBillingStats.mockReturnValue({
      stats: { totalSpent: 1.5, totalLoc: 150, averageRate: 0.01 },
      isLoading: false,
    });
    mockUseBillingHistory.mockReturnValue({
      history: [],
      isLoading: false,
    });
    render(<BillingPage />);
    expect(screen.getAllByText("$1.50").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("150").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("$0.01/LOC").length).toBeGreaterThanOrEqual(1);
  });

  it("renders payment history items", () => {
    mockUseBillingStats.mockReturnValue({
      stats: { totalSpent: 0.2, totalLoc: 20, averageRate: 0.01 },
      isLoading: false,
    });
    mockUseBillingHistory.mockReturnValue({
      history: [
        {
          id: "p1",
          fixId: "fix-001-abc-def-ghi",
          amount: 0.08,
          method: "stripe",
          status: "completed",
          createdAt: "2026-02-09T00:00:00.000Z",
        },
        {
          id: "p2",
          fixId: "fix-002-abc-def-ghi",
          amount: 0.12,
          method: "crypto",
          status: "completed",
          createdAt: "2026-02-08T00:00:00.000Z",
        },
      ],
      isLoading: false,
    });
    render(<BillingPage />);
    expect(screen.getByText("Fix fix-001-")).toBeDefined();
    expect(screen.getByText("Fix fix-002-")).toBeDefined();
    expect(screen.getByText("$0.08")).toBeDefined();
    expect(screen.getByText("$0.12")).toBeDefined();
  });

  it("shows empty message when no payments match filters", () => {
    mockUseBillingStats.mockReturnValue({
      stats: { totalSpent: 0, totalLoc: 0, averageRate: 0.01 },
      isLoading: false,
    });
    mockUseBillingHistory.mockReturnValue({
      history: [],
      isLoading: false,
    });
    render(<BillingPage />);
    expect(
      screen.getAllByText("No payments found for the selected filters.")
        .length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders export CSV button disabled when no history", () => {
    mockUseBillingStats.mockReturnValue({
      stats: { totalSpent: 0, totalLoc: 0, averageRate: 0.01 },
      isLoading: false,
    });
    mockUseBillingHistory.mockReturnValue({
      history: [],
      isLoading: false,
    });
    render(<BillingPage />);
    const exportBtns = screen.getAllByText("Export CSV");
    const btn = exportBtns[0]?.closest("button");
    expect(btn?.disabled).toBe(true);
  });

  it("renders time range tabs", () => {
    mockUseBillingStats.mockReturnValue({
      stats: null,
      isLoading: false,
    });
    mockUseBillingHistory.mockReturnValue({
      history: [],
      isLoading: false,
    });
    render(<BillingPage />);
    expect(screen.getAllByText("All").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("7d").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("30d").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("90d").length).toBeGreaterThanOrEqual(1);
  });
});
