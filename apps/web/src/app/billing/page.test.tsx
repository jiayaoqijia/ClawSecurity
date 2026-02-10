import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import BillingPage from "./page";

const mockUseSubscription = vi.fn();
const mockUseBillingHistory = vi.fn();

vi.mock("@/lib/hooks/use-subscription", () => ({
  useSubscription: (...args: unknown[]) => mockUseSubscription(...args),
}));

vi.mock("@/lib/hooks/use-billing", () => ({
  useBillingHistory: (...args: unknown[]) => mockUseBillingHistory(...args),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
    className?: string;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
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
    asChild?: boolean;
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
  }: {
    children: React.ReactNode;
    value?: string;
    onValueChange?: (v: string) => void;
  }) => <div data-testid="tabs">{children}</div>,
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
  Crown: () => <span data-testid="icon-crown" />,
  BarChart3: () => <span data-testid="icon-barchart" />,
  CalendarDays: () => <span data-testid="icon-calendar" />,
}));

describe("BillingPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders billing heading", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "free", cancelAtPeriodEnd: false },
      usage: null,
      isLoading: false,
    });
    mockUseBillingHistory.mockReturnValue({
      history: [],
      isLoading: false,
    });
    render(<BillingPage />);
    expect(screen.getAllByText("Billing").length).toBeGreaterThanOrEqual(1);
  });

  it("shows loading skeletons when subscription is loading", () => {
    mockUseSubscription.mockReturnValue({
      subscription: null,
      usage: null,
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

  it("renders Current Plan card with tier name", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "pro", cancelAtPeriodEnd: false },
      usage: { fixesUsedThisMonth: 2 },
      isLoading: false,
    });
    mockUseBillingHistory.mockReturnValue({
      history: [],
      isLoading: false,
    });
    render(<BillingPage />);
    expect(
      screen.getAllByText("Current Plan").length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("pro").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("$19/mo").length).toBeGreaterThanOrEqual(1);
  });

  it("renders Usage card showing fixes used for Pro", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "pro", cancelAtPeriodEnd: false },
      usage: { fixesUsedThisMonth: 3 },
      isLoading: false,
    });
    mockUseBillingHistory.mockReturnValue({
      history: [],
      isLoading: false,
    });
    render(<BillingPage />);
    expect(screen.getAllByText("3/5").length).toBeGreaterThanOrEqual(1);
  });

  it("renders Unlimited for enterprise usage", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "enterprise", cancelAtPeriodEnd: false },
      usage: { fixesUsedThisMonth: 50 },
      isLoading: false,
    });
    mockUseBillingHistory.mockReturnValue({
      history: [],
      isLoading: false,
    });
    render(<BillingPage />);
    expect(screen.getAllByText("Unlimited").length).toBeGreaterThanOrEqual(1);
  });

  it("renders dash for free tier usage", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "free", cancelAtPeriodEnd: false },
      usage: null,
      isLoading: false,
    });
    mockUseBillingHistory.mockReturnValue({
      history: [],
      isLoading: false,
    });
    render(<BillingPage />);
    expect(screen.getAllByText("\u2014").length).toBeGreaterThanOrEqual(1);
  });

  it("renders payment history with Subscription label", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "pro", cancelAtPeriodEnd: false },
      usage: { fixesUsedThisMonth: 1 },
      isLoading: false,
    });
    mockUseBillingHistory.mockReturnValue({
      history: [
        {
          id: "p1",
          fixId: "sub-001-abc-def-ghi",
          amount: 19.0,
          method: "stripe",
          status: "completed",
          createdAt: "2026-02-01T00:00:00Z",
        },
      ],
      isLoading: false,
    });
    render(<BillingPage />);
    expect(
      screen.getAllByText(/Subscription/).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("shows Manage Subscription button for paid tiers", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "pro", cancelAtPeriodEnd: false },
      usage: { fixesUsedThisMonth: 0 },
      isLoading: false,
    });
    mockUseBillingHistory.mockReturnValue({
      history: [],
      isLoading: false,
    });
    render(<BillingPage />);
    expect(
      screen.getAllByText("Manage Subscription").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders time range tabs", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "free", cancelAtPeriodEnd: false },
      usage: null,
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
