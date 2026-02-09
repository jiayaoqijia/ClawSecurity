import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import FixPreviewPage from "./page";

const mockCreateStripeCheckout = vi.fn();

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "fix-test-id" }),
}));

vi.mock("@/lib/api", () => ({
  createStripeCheckout: (...args: unknown[]) =>
    mockCreateStripeCheckout(...args),
  ApiError: class extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  },
}));

vi.mock("@/lib/mock-data", () => ({
  mockFix: {
    id: "fix1",
    findingId: "f1",
    title: "Parameterize SQL query",
    locCount: 8,
    price: 0.08,
    status: "preview",
    oldCode: "const q = 'SELECT * FROM users WHERE id = ' + id;",
    newCode: "const q = 'SELECT * FROM users WHERE id = $1';",
  },
  mockFindings: [
    {
      id: "f1",
      title: "SQL Injection in user query",
      severity: "critical",
      file: "src/db/users.ts",
      line: 42,
      engine: "Semgrep",
      owasp: "A03:2021",
      description: "User input concatenated into SQL query.",
    },
  ],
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
    className?: string;
    size?: string;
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

vi.mock("@/components/severity-badge", () => ({
  SeverityBadge: ({ severity }: { severity: string }) => (
    <span data-testid="severity-badge">{severity}</span>
  ),
}));

vi.mock("@/components/diff-viewer", () => ({
  DiffViewer: ({
    fileName,
  }: {
    oldCode: string;
    newCode: string;
    fileName: string;
  }) => (
    <div data-testid="diff-viewer">
      <span>{fileName}</span>
    </div>
  ),
}));

vi.mock("@/components/usdc-payment", () => ({
  UsdcPayment: ({
    amount,
    onSuccess,
  }: {
    fixId: string;
    amount: number;
    onSuccess: () => void;
  }) => (
    <button data-testid="usdc-payment" onClick={onSuccess}>
      Pay ${amount.toFixed(2)} USDC
    </button>
  ),
}));

vi.mock("lucide-react", () => ({
  CreditCard: () => <span data-testid="icon-credit-card" />,
  FileCode: () => <span data-testid="icon-file" />,
  DollarSign: () => <span data-testid="icon-dollar" />,
  Loader2: () => <span data-testid="icon-loader" />,
}));

describe("FixPreviewPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders fix preview heading", () => {
    render(<FixPreviewPage />);
    expect(
      screen.getAllByText("Fix Preview").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders finding details card", () => {
    render(<FixPreviewPage />);
    expect(
      screen.getAllByText("SQL Injection in user query").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByTestId("severity-badge").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders diff viewer component", () => {
    render(<FixPreviewPage />);
    expect(
      screen.getAllByTestId("diff-viewer").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders price quote with LOC count and total", () => {
    render(<FixPreviewPage />);
    expect(screen.getAllByText("8 LOC").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("$0.01/LOC").length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("$0.08").length).toBeGreaterThanOrEqual(1);
  });

  it("renders stripe and USDC payment options", () => {
    render(<FixPreviewPage />);
    expect(
      screen.getAllByText("Pay with Stripe").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByTestId("usdc-payment").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("shows success message after USDC payment", () => {
    render(<FixPreviewPage />);
    const usdcBtns = screen.getAllByTestId("usdc-payment");
    fireEvent.click(usdcBtns[0]!);
    expect(
      screen.getAllByText("Payment successful! Your fix patch is ready.")
        .length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("calls createStripeCheckout on stripe button click", async () => {
    mockCreateStripeCheckout.mockResolvedValue({
      url: "https://checkout.stripe.com/test",
    });

    // Mock window.location
    const originalLocation = window.location;
    Object.defineProperty(window, "location", {
      writable: true,
      value: { ...originalLocation, href: "" },
    });

    render(<FixPreviewPage />);
    const stripeBtns = screen.getAllByText("Pay with Stripe");
    const btn = stripeBtns[0]!.closest("button")!;
    fireEvent.click(btn);

    await waitFor(() => {
      expect(mockCreateStripeCheckout).toHaveBeenCalledWith("fix-test-id", 8);
    });

    // Restore
    Object.defineProperty(window, "location", {
      writable: true,
      value: originalLocation,
    });
  });
});
