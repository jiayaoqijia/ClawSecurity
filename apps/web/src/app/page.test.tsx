import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import DashboardPage from "./page";

const mockGetDashboardStats = vi.fn();
const mockGetScans = vi.fn();
const mockGetScanFindings = vi.fn();

vi.mock("@/lib/api", () => ({
  getDashboardStats: (...args: unknown[]) => mockGetDashboardStats(...args),
  getScans: (...args: unknown[]) => mockGetScans(...args),
  getScanFindings: (...args: unknown[]) => mockGetScanFindings(...args),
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
  }) => <div className={className}>{children}</div>,
  CardContent: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CardHeader: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <div className={className}>{children}</div>,
  CardTitle: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <h2 className={className}>{children}</h2>,
}));

vi.mock("@/components/ui/skeleton", () => ({
  Skeleton: ({ className }: { className?: string }) => (
    <div data-testid="skeleton" className={className} />
  ),
}));

vi.mock("@/components/stat-card", () => ({
  StatCard: ({
    title,
    value,
  }: {
    title: string;
    value: string | number;
    icon?: unknown;
    iconClassName?: string;
  }) => (
    <div data-testid="stat-card">
      <span>{title}</span>
      <span>{value}</span>
    </div>
  ),
}));

vi.mock("@/components/finding-card", () => ({
  FindingCard: ({ finding }: { finding: { title: string } }) => (
    <div data-testid="finding-card">{finding.title}</div>
  ),
}));

vi.mock("@/components/scan-form", () => ({
  ScanForm: () => <div data-testid="scan-form">Scan Form</div>,
}));

vi.mock("@/components/health-score", () => ({
  HealthScore: ({ score }: { score: number }) => (
    <div data-testid="health-score">{score}</div>
  ),
}));

vi.mock("@/components/charts/owasp-radar", () => ({
  OWASPRadar: () => <div data-testid="owasp-radar">OWASP Radar</div>,
}));

describe("DashboardPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders loading skeleton initially", () => {
    mockGetDashboardStats.mockReturnValue(new Promise(() => {}));
    mockGetScans.mockReturnValue(new Promise(() => {}));
    render(<DashboardPage />);
    const skeletons = screen.getAllByTestId("skeleton");
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("renders dashboard heading in skeleton state", () => {
    mockGetDashboardStats.mockReturnValue(new Promise(() => {}));
    mockGetScans.mockReturnValue(new Promise(() => {}));
    render(<DashboardPage />);
    expect(
      screen.getAllByText("Dashboard").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders stat cards after loading", async () => {
    mockGetDashboardStats.mockResolvedValue({
      totalScans: 10,
      criticalFindings: 3,
      fixesApplied: 5,
      healthScore: 85,
    });
    mockGetScans.mockResolvedValue([]);
    render(<DashboardPage />);
    const cards = await screen.findAllByTestId("stat-card");
    expect(cards.length).toBe(4);
  });

  it("renders empty state when no findings", async () => {
    mockGetDashboardStats.mockResolvedValue({
      totalScans: 0,
      criticalFindings: 0,
      fixesApplied: 0,
      healthScore: 100,
    });
    mockGetScans.mockResolvedValue([]);
    render(<DashboardPage />);
    const noScans = await screen.findByText("No scans yet");
    expect(noScans).toBeDefined();
  });

  it("renders error state with zeroed stats", async () => {
    mockGetDashboardStats.mockRejectedValue(new Error("Network error"));
    mockGetScans.mockRejectedValue(new Error("Network error"));
    render(<DashboardPage />);
    // After error, it should show stat cards with zeroed data
    const cards = await screen.findAllByTestId("stat-card");
    expect(cards.length).toBeGreaterThanOrEqual(4);
  });
});
