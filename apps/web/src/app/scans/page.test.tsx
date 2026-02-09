import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import ScansPage from "./page";

const mockUseScans = vi.fn();

vi.mock("@/lib/hooks/use-scans", () => ({
  useScans: (...args: unknown[]) => mockUseScans(...args),
}));

vi.mock("@/lib/utils", () => ({
  cn: (...inputs: string[]) => inputs.filter(Boolean).join(" "),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

vi.mock("@/components/ui/card", () => ({
  Card: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <div className={className}>{children}</div>,
  CardContent: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <div className={className}>{children}</div>,
  CardHeader: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CardTitle: ({ children }: { children: React.ReactNode }) => (
    <h2>{children}</h2>
  ),
}));

vi.mock("@/components/ui/badge", () => ({
  Badge: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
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
    variant?: string;
    size?: string;
  }) => <button {...props}>{children}</button>,
}));

vi.mock("@/components/ui/skeleton", () => ({
  Skeleton: ({ className }: { className?: string }) => (
    <div data-testid="skeleton" className={className} />
  ),
}));

vi.mock("@/components/scan-form", () => ({
  ScanForm: () => <div data-testid="scan-form">Scan Form</div>,
}));

vi.mock("lucide-react", () => ({
  Clock: () => <span data-testid="icon-clock" />,
  ExternalLink: () => <span data-testid="icon-external" />,
  RefreshCw: () => <span data-testid="icon-refresh" />,
}));

describe("ScansPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders scans heading", () => {
    mockUseScans.mockReturnValue({
      scans: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<ScansPage />);
    expect(screen.getAllByText("Scans").length).toBeGreaterThanOrEqual(1);
  });

  it("shows loading skeletons while loading", () => {
    mockUseScans.mockReturnValue({
      scans: [],
      isLoading: true,
      error: null,
      refetch: vi.fn(),
    });
    render(<ScansPage />);
    const skeletons = screen.getAllByTestId("skeleton");
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("renders scan list with items", () => {
    mockUseScans.mockReturnValue({
      scans: [
        {
          id: "s1",
          repoUrl: "https://github.com/test/repo",
          status: "completed",
          findingsCount: 5,
          createdAt: "2026-02-09T00:00:00.000Z",
        },
        {
          id: "s2",
          repoUrl: "https://github.com/test/repo2",
          status: "running",
          findingsCount: 0,
          createdAt: "2026-02-08T00:00:00.000Z",
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<ScansPage />);
    expect(
      screen.getByText("https://github.com/test/repo"),
    ).toBeDefined();
    expect(
      screen.getByText("https://github.com/test/repo2"),
    ).toBeDefined();
    expect(screen.getByText("5 findings")).toBeDefined();
  });

  it("shows empty state when no scans", () => {
    mockUseScans.mockReturnValue({
      scans: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<ScansPage />);
    expect(
      screen.getAllByText(
        "No scans yet. Submit a repository URL above to get started.",
      ).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders scan form component", () => {
    mockUseScans.mockReturnValue({
      scans: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<ScansPage />);
    expect(screen.getAllByTestId("scan-form").length).toBeGreaterThanOrEqual(1);
  });

  it("shows error state with retry button", () => {
    const refetchFn = vi.fn();
    mockUseScans.mockReturnValue({
      scans: [],
      isLoading: false,
      error: "Failed to fetch scans",
      refetch: refetchFn,
    });
    render(<ScansPage />);
    expect(screen.getByText("Using cached data.")).toBeDefined();
    expect(screen.getByText("Retry")).toBeDefined();
  });

  it("links each scan to its detail page", () => {
    mockUseScans.mockReturnValue({
      scans: [
        {
          id: "scan-abc",
          repoUrl: "https://github.com/unique/link-test",
          status: "completed",
          findingsCount: 3,
          createdAt: "2026-02-09T00:00:00.000Z",
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<ScansPage />);
    const links = screen.getAllByText("https://github.com/unique/link-test");
    const link = links[0]?.closest("a");
    expect(link?.getAttribute("href")).toBe("/scan/scan-abc");
  });
});
