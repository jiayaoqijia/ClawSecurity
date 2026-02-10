import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import FixPreviewPage from "./page";

const mockUseSubscription = vi.fn();

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "fix-test-id" }),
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

vi.mock("@/lib/hooks/use-subscription", () => ({
  useSubscription: (...args: unknown[]) => mockUseSubscription(...args),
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

vi.mock("lucide-react", () => ({
  FileCode: () => <span data-testid="icon-file" />,
  Download: () => <span data-testid="icon-download" />,
  Lock: () => <span data-testid="icon-lock" />,
  ArrowUpRight: () => <span data-testid="icon-arrow" />,
}));

describe("FixPreviewPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders fix preview heading", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "free" },
      usage: null,
      isLoading: false,
      isFreeTier: true,
      canAccessFixes: false,
    });
    render(<FixPreviewPage />);
    expect(
      screen.getAllByText("Fix Preview").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders finding details card", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "free" },
      usage: null,
      isLoading: false,
      isFreeTier: true,
      canAccessFixes: false,
    });
    render(<FixPreviewPage />);
    expect(
      screen.getAllByText("SQL Injection in user query").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("shows upgrade CTA for free tier", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "free" },
      usage: null,
      isLoading: false,
      isFreeTier: true,
      canAccessFixes: false,
    });
    render(<FixPreviewPage />);
    expect(
      screen.getAllByText("Upgrade to Pro to unlock fixes").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("shows redacted diff for free tier", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "free" },
      usage: null,
      isLoading: false,
      isFreeTier: true,
      canAccessFixes: false,
    });
    render(<FixPreviewPage />);
    expect(screen.getAllByTestId("icon-lock").length).toBeGreaterThanOrEqual(1);
  });

  it("shows download button and usage for pro tier", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "pro" },
      usage: { fixesUsedThisMonth: 2, fixesRemaining: 3, scansThisMonth: 5, periodEnd: "2026-03-01" },
      isLoading: false,
      isFreeTier: false,
      canAccessFixes: true,
    });
    render(<FixPreviewPage />);
    expect(
      screen.getAllByText("Download Patch").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("2/5 fixes used").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("shows limit reached message for pro with exhausted fixes", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "pro" },
      usage: { fixesUsedThisMonth: 5, fixesRemaining: 0, scansThisMonth: 10, periodEnd: "2026-03-01" },
      isLoading: false,
      isFreeTier: false,
      canAccessFixes: false,
    });
    render(<FixPreviewPage />);
    expect(
      screen.getAllByText(/Fix limit reached/).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText(/Upgrade to Enterprise/).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("shows download button for enterprise tier", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "enterprise" },
      usage: { fixesUsedThisMonth: 50, fixesRemaining: -1, scansThisMonth: 100, periodEnd: "2026-03-01" },
      isLoading: false,
      isFreeTier: false,
      canAccessFixes: true,
    });
    render(<FixPreviewPage />);
    expect(
      screen.getAllByText("Download Patch").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders diff viewer component", () => {
    mockUseSubscription.mockReturnValue({
      subscription: { tier: "pro" },
      usage: { fixesUsedThisMonth: 0, fixesRemaining: 5, scansThisMonth: 0, periodEnd: "2026-03-01" },
      isLoading: false,
      isFreeTier: false,
      canAccessFixes: true,
    });
    render(<FixPreviewPage />);
    expect(
      screen.getAllByTestId("diff-viewer").length,
    ).toBeGreaterThanOrEqual(1);
  });
});
