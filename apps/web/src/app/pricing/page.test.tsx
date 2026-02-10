import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import PricingPage from "./page";

const mockCreateSubscriptionCheckout = vi.fn();

vi.mock("@/lib/api", () => ({
  createSubscriptionCheckout: (...args: unknown[]) =>
    mockCreateSubscriptionCheckout(...args),
  ApiError: class extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  },
}));

vi.mock("@/lib/utils", () => ({
  cn: (...inputs: string[]) => inputs.filter(Boolean).join(" "),
}));

vi.mock("@/components/ui/card", () => ({
  Card: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => (
    <div data-testid="card" className={className}>
      {children}
    </div>
  ),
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
    className?: string;
    variant?: string;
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

vi.mock("lucide-react", () => ({
  Check: () => <span data-testid="icon-check" />,
  Loader2: () => <span data-testid="icon-loader" />,
}));

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

describe("PricingPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders pricing heading", () => {
    render(<PricingPage />);
    expect(screen.getAllByText("Pricing").length).toBeGreaterThanOrEqual(1);
  });

  it("renders three plan cards", () => {
    render(<PricingPage />);
    expect(screen.getAllByTestId("card").length).toBeGreaterThanOrEqual(3);
  });

  it("renders correct plan names", () => {
    render(<PricingPage />);
    expect(screen.getAllByText("Free").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Pro").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Enterprise").length).toBeGreaterThanOrEqual(1);
  });

  it("renders correct prices", () => {
    render(<PricingPage />);
    expect(screen.getAllByText("$0").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("$19").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("$99").length).toBeGreaterThanOrEqual(1);
  });

  it("renders CTA buttons", () => {
    render(<PricingPage />);
    expect(
      screen.getAllByText("Get Started").length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Coming Soon").length).toBeGreaterThanOrEqual(1);
  });

  it("disables coming-soon plan buttons", () => {
    render(<PricingPage />);
    const comingSoonBtns = screen.getAllByText("Coming Soon");
    for (const btn of comingSoonBtns) {
      const button = btn.closest("button");
      expect(button).toBeDefined();
      expect(button!.disabled).toBe(true);
    }
  });

  it("renders fix limits", () => {
    render(<PricingPage />);
    expect(
      screen.getAllByText("Scans only").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("5 fixes/month").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Unlimited fixes").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("shows Most Popular badge on Pro", () => {
    render(<PricingPage />);
    expect(
      screen.getAllByText("Most Popular").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("does not call createSubscriptionCheckout for coming-soon plans", () => {
    render(<PricingPage />);
    const comingSoonBtns = screen.getAllByText("Coming Soon");
    for (const btn of comingSoonBtns) {
      const button = btn.closest("button")!;
      fireEvent.click(button);
    }
    expect(mockCreateSubscriptionCheckout).not.toHaveBeenCalled();
  });
});
