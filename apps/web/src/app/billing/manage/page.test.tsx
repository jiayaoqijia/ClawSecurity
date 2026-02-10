import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ManageSubscriptionPage from "./page";

const mockUseSubscription = vi.fn();
const mockCancelSubscription = vi.fn();
const mockReactivateSubscription = vi.fn();
const mockChangeSubscription = vi.fn();

vi.mock("@/lib/hooks/use-subscription", () => ({
  useSubscription: (...args: unknown[]) => mockUseSubscription(...args),
}));

vi.mock("@/lib/api", () => ({
  cancelSubscription: (...args: unknown[]) =>
    mockCancelSubscription(...args),
  reactivateSubscription: (...args: unknown[]) =>
    mockReactivateSubscription(...args),
  changeSubscription: (...args: unknown[]) =>
    mockChangeSubscription(...args),
  ApiError: class extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  },
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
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
    variant?: string;
    asChild?: boolean;
  }) => (
    <button disabled={disabled} onClick={onClick} {...props}>
      {children}
    </button>
  ),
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

vi.mock("@/components/ui/separator", () => ({
  Separator: () => <hr />,
}));

vi.mock("@/components/ui/skeleton", () => ({
  Skeleton: ({ className }: { className?: string }) => (
    <div data-testid="skeleton" className={className} />
  ),
}));

vi.mock("lucide-react", () => ({
  Crown: () => <span data-testid="icon-crown" />,
  ArrowUpRight: () => <span data-testid="icon-up" />,
  ArrowDownRight: () => <span data-testid="icon-down" />,
  XCircle: () => <span data-testid="icon-x" />,
  RotateCcw: () => <span data-testid="icon-rotate" />,
  Loader2: () => <span data-testid="icon-loader" />,
}));

describe("ManageSubscriptionPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders heading", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "pro", cancelAtPeriodEnd: false },
      isLoading: false,
      isFreeTier: false,
      refetch: vi.fn(),
    });
    render(<ManageSubscriptionPage />);
    expect(
      screen.getAllByText("Manage Subscription").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("shows loading skeleton when loading", () => {
    mockUseSubscription.mockReturnValue({
      subscription: null,
      isLoading: true,
      isFreeTier: true,
      refetch: vi.fn(),
    });
    render(<ManageSubscriptionPage />);
    expect(screen.getAllByTestId("skeleton").length).toBeGreaterThan(0);
  });

  it("shows cancel button for active paid subscription", () => {
    mockUseSubscription.mockReturnValue({
      subscription: {
        tier: "pro",
        cancelAtPeriodEnd: false,
        currentPeriodEnd: "2026-03-01T00:00:00Z",
      },
      isLoading: false,
      isFreeTier: false,
      refetch: vi.fn(),
    });
    render(<ManageSubscriptionPage />);
    expect(
      screen.getAllByText("Cancel Subscription").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("shows reactivate button for canceled subscription", () => {
    mockUseSubscription.mockReturnValue({
      subscription: {
        tier: "pro",
        cancelAtPeriodEnd: true,
        currentPeriodEnd: "2026-03-01T00:00:00Z",
      },
      isLoading: false,
      isFreeTier: false,
      refetch: vi.fn(),
    });
    render(<ManageSubscriptionPage />);
    expect(
      screen.getAllByText("Reactivate Subscription").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("shows upgrade option for pro tier", () => {
    mockUseSubscription.mockReturnValue({
      subscription: {
        tier: "pro",
        cancelAtPeriodEnd: false,
        currentPeriodEnd: "2026-03-01T00:00:00Z",
      },
      isLoading: false,
      isFreeTier: false,
      refetch: vi.fn(),
    });
    render(<ManageSubscriptionPage />);
    expect(
      screen.getAllByText(/Upgrade to Enterprise/).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("shows View Plans link for free tier", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "free", cancelAtPeriodEnd: false },
      isLoading: false,
      isFreeTier: true,
      refetch: vi.fn(),
    });
    render(<ManageSubscriptionPage />);
    expect(
      screen.getAllByText("View Plans").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("calls cancelSubscription on cancel click", async () => {
    const refetch = vi.fn();
    mockCancelSubscription.mockResolvedValue({ ok: true });
    mockUseSubscription.mockReturnValue({
      subscription: {
        tier: "pro",
        cancelAtPeriodEnd: false,
        currentPeriodEnd: "2026-03-01T00:00:00Z",
      },
      isLoading: false,
      isFreeTier: false,
      refetch,
    });
    render(<ManageSubscriptionPage />);
    const cancelBtns = screen.getAllByText("Cancel Subscription");
    fireEvent.click(cancelBtns[0]!.closest("button")!);

    await waitFor(() => {
      expect(mockCancelSubscription).toHaveBeenCalled();
    });
  });
});
