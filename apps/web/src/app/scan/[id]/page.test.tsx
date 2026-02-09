import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ScanResultsPage from "./page";

const mockUseScan = vi.fn();

vi.mock("@/lib/hooks/use-scan", () => ({
  useScan: (...args: unknown[]) => mockUseScan(...args),
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "test-scan-id" }),
}));

vi.mock("@/lib/utils", () => ({
  cn: (...inputs: string[]) => inputs.filter(Boolean).join(" "),
}));

vi.mock("@/components/ui/card", () => ({
  Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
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

vi.mock("@/components/ui/skeleton", () => ({
  Skeleton: ({ className }: { className?: string }) => (
    <div data-testid="skeleton" className={className} />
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

vi.mock("@/components/ui/input", () => ({
  Input: (props: Record<string, unknown>) => <input {...props} />,
}));

vi.mock("@/components/ui/table", () => ({
  Table: ({ children }: { children: React.ReactNode }) => (
    <table>{children}</table>
  ),
  TableBody: ({ children }: { children: React.ReactNode }) => (
    <tbody>{children}</tbody>
  ),
  TableCell: ({
    children,
    colSpan,
    className,
  }: {
    children: React.ReactNode;
    colSpan?: number;
    className?: string;
  }) => (
    <td colSpan={colSpan} className={className}>
      {children}
    </td>
  ),
  TableHead: ({
    children,
    className,
    onClick,
  }: {
    children: React.ReactNode;
    className?: string;
    onClick?: () => void;
  }) => (
    <th className={className} onClick={onClick}>
      {children}
    </th>
  ),
  TableHeader: ({ children }: { children: React.ReactNode }) => (
    <thead>{children}</thead>
  ),
  TableRow: ({
    children,
    className,
    onClick,
  }: {
    children: React.ReactNode;
    className?: string;
    onClick?: () => void;
  }) => (
    <tr className={className} onClick={onClick}>
      {children}
    </tr>
  ),
}));

vi.mock("@/components/severity-badge", () => ({
  SeverityBadge: ({ severity }: { severity: string }) => (
    <span data-testid="severity-badge">{severity}</span>
  ),
}));

vi.mock("lucide-react", () => ({
  ChevronDown: () => <span />,
  ChevronUp: () => <span />,
  ChevronsUpDown: () => <span />,
  FileCode: () => <span />,
  RefreshCw: () => <span />,
}));

describe("ScanResultsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows loading skeleton when loading", () => {
    mockUseScan.mockReturnValue({
      scan: null,
      findings: [],
      isLoading: true,
      error: null,
      refetch: vi.fn(),
    });
    render(<ScanResultsPage />);
    const skeletons = screen.getAllByTestId("skeleton");
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("renders scan results heading", () => {
    mockUseScan.mockReturnValue({
      scan: {
        id: "test-scan-id",
        repoUrl: "https://github.com/test/repo",
        status: "completed",
        findingsCount: 2,
        createdAt: "2026-02-09T00:00:00.000Z",
      },
      findings: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<ScanResultsPage />);
    expect(
      screen.getAllByText("Scan Results").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("displays findings in a table", () => {
    mockUseScan.mockReturnValue({
      scan: {
        id: "test-scan-id",
        repoUrl: "https://github.com/test/repo",
        status: "completed",
        findingsCount: 2,
        createdAt: "2026-02-09T00:00:00.000Z",
      },
      findings: [
        {
          id: "f1",
          title: "SQL Injection",
          severity: "critical",
          file: "src/db.ts",
          line: 42,
          engine: "Semgrep",
          owasp: "A03:2021",
          description: "SQL injection vulnerability",
        },
        {
          id: "f2",
          title: "XSS in template",
          severity: "high",
          file: "src/views.ts",
          line: 10,
          engine: "Semgrep",
          owasp: "A07:2021",
          description: "Cross-site scripting vulnerability",
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<ScanResultsPage />);
    expect(screen.getByText("2 findings")).toBeDefined();
    expect(screen.getByText("SQL Injection")).toBeDefined();
    expect(screen.getByText("XSS in template")).toBeDefined();
  });

  it("shows filter input for findings", () => {
    mockUseScan.mockReturnValue({
      scan: null,
      findings: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<ScanResultsPage />);
    const filterInputs = screen.getAllByPlaceholderText("Filter findings...");
    expect(filterInputs.length).toBeGreaterThanOrEqual(1);
  });

  it("shows error message with retry button", () => {
    mockUseScan.mockReturnValue({
      scan: null,
      findings: [],
      isLoading: false,
      error: "Network error",
      refetch: vi.fn(),
    });
    render(<ScanResultsPage />);
    expect(
      screen.getAllByText("Using cached data.").length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Retry").length).toBeGreaterThanOrEqual(1);
  });

  it("shows empty state when no findings match filter", () => {
    mockUseScan.mockReturnValue({
      scan: {
        id: "test-scan-id",
        repoUrl: "https://github.com/test/repo",
        status: "completed",
        findingsCount: 0,
        createdAt: "2026-02-09T00:00:00.000Z",
      },
      findings: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<ScanResultsPage />);
    expect(
      screen.getAllByText("No findings match your filter.").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders repo URL in subtitle when scan is loaded", () => {
    mockUseScan.mockReturnValue({
      scan: {
        id: "test-scan-id",
        repoUrl: "https://github.com/test/repo",
        status: "completed",
        findingsCount: 0,
        createdAt: "2026-02-09T00:00:00.000Z",
      },
      findings: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<ScanResultsPage />);
    expect(
      screen.getAllByText("Findings for https://github.com/test/repo").length,
    ).toBeGreaterThanOrEqual(1);
  });
});
