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
  Eye: () => <span data-testid="icon-eye" />,
  Crosshair: () => <span data-testid="icon-crosshair" />,
}));

describe("LandingPage", () => {
  it("renders hero heading", () => {
    render(<LandingPage />);
    expect(
      screen.getAllByText(/The Security Platform for/).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders hero subtext with attack surface messaging", () => {
    render(<LandingPage />);
    expect(
      screen.getAllByText(/Map your entire attack surface/).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders agentic era badge", () => {
    render(<LandingPage />);
    expect(
      screen.getAllByText("Built for the agentic era").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders CTA links", () => {
    render(<LandingPage />);
    expect(
      screen.getAllByText("Start a Free Scan").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("See How It Works").length,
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
      screen.getAllByText(/3 Engines/).length,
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
      screen.getAllByText("Connect Your Repo").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Autonomous Threat Detection").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Prioritized Intelligence").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Verified Remediation").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders features section with six features", () => {
    render(<LandingPage />);
    expect(
      screen.getAllByText("Why ClawSecurity").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Full-Stack Threat Detection").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Autonomous Remediation").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText(/200\+ Rules/).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Isolated by Design").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Results at Machine Speed").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Free Scans, Premium Fixes").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders CTA section", () => {
    render(<LandingPage />);
    expect(
      screen.getAllByText("Start Defending Your Code Today").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Compare Plans").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders demo section", () => {
    render(<LandingPage />);
    expect(
      screen.getAllByText("Scan Your First Repo").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByTestId("demo-scan-form").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders cards for stats, how-it-works, and features", () => {
    render(<LandingPage />);
    const cards = screen.getAllByTestId("card");
    // 4 stats + 4 how-it-works + 6 features + 1 demo = 15 minimum
    expect(cards.length).toBeGreaterThanOrEqual(14);
  });

  it("links primary CTA to demo section", () => {
    render(<LandingPage />);
    const scanLinks = screen.getAllByText("Start a Free Scan");
    const link = scanLinks[0].closest("a");
    expect(link?.getAttribute("href")).toBe("#demo");
  });

  it("links pricing buttons to /pricing", () => {
    render(<LandingPage />);
    const pricingLinks = screen.getAllByText("Compare Plans");
    const link = pricingLinks[0].closest("a");
    expect(link?.getAttribute("href")).toBe("/pricing");
  });
});
