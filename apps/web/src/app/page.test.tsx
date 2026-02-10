import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import LandingPage from "./page";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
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
    asChild,
    ...props
  }: {
    children: React.ReactNode;
    asChild?: boolean;
    size?: string;
    variant?: string;
  }) => (asChild ? <>{children}</> : <button {...props}>{children}</button>),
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

vi.mock("@/components/demo-scan-form", () => ({
  DemoScanForm: () => <div data-testid="demo-scan-form">Demo Scan Form</div>,
}));

vi.mock("lucide-react", () => ({
  Shield: () => <span data-testid="icon-shield" />,
  ScanSearch: () => <span data-testid="icon-scan" />,
  Wrench: () => <span data-testid="icon-wrench" />,
  Zap: () => <span data-testid="icon-zap" />,
  Lock: () => <span data-testid="icon-lock" />,
  GitBranch: () => <span data-testid="icon-git" />,
  BarChart3: () => <span data-testid="icon-chart" />,
  ArrowRight: () => <span data-testid="icon-arrow" />,
  CheckCircle2: () => <span data-testid="icon-check" />,
}));

describe("LandingPage", () => {
  it("renders hero heading", () => {
    render(<LandingPage />);
    expect(
      screen.getAllByText(/Find and fix security vulnerabilities/).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders hero subtext with product name", () => {
    render(<LandingPage />);
    expect(
      screen.getAllByText(/ClawSecurity scans your code/).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders free scan badge", () => {
    render(<LandingPage />);
    expect(
      screen.getAllByText("Free security scans for every repository").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders dashboard and pricing CTA links", () => {
    render(<LandingPage />);
    expect(
      screen.getAllByText("Go to Dashboard").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("View Pricing").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders stats section with four stats", () => {
    render(<LandingPage />);
    expect(
      screen.getAllByText("200+").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Security Rules").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Scan Engines").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("<5 min").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders how it works section with four steps", () => {
    render(<LandingPage />);
    expect(
      screen.getAllByText("How It Works").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Submit Your Repo").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Automated Analysis").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Review Findings").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Apply Fixes").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders features section with six features", () => {
    render(<LandingPage />);
    expect(
      screen.getAllByText("Features").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Multi-Engine Scanning").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("AI-Powered Remediation").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("OWASP Top 10 Coverage").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Sandboxed Execution").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Fast Results").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Flexible Billing").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders CTA section", () => {
    render(<LandingPage />);
    expect(
      screen.getAllByText("Ready to secure your code?").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Start Free Scan").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Compare Plans").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders try it free demo section", () => {
    render(<LandingPage />);
    expect(
      screen.getAllByText("Try It Free").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByTestId("demo-scan-form").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders cards for stats, how-it-works, and features", () => {
    render(<LandingPage />);
    const cards = screen.getAllByTestId("card");
    // 4 stats + 4 how-it-works + 6 features = 14 minimum
    expect(cards.length).toBeGreaterThanOrEqual(14);
  });

  it("links dashboard buttons to /dashboard", () => {
    render(<LandingPage />);
    const dashLinks = screen.getAllByText("Go to Dashboard");
    const link = dashLinks[0].closest("a");
    expect(link?.getAttribute("href")).toBe("/dashboard");
  });

  it("links pricing buttons to /pricing", () => {
    render(<LandingPage />);
    const pricingLinks = screen.getAllByText("View Pricing");
    const link = pricingLinks[0].closest("a");
    expect(link?.getAttribute("href")).toBe("/pricing");
  });
});
