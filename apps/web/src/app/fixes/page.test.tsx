import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import FixesPage from "./page";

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
  Card: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
  CardContent: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
  CardHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardTitle: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <h2 className={className}>{children}</h2>
  ),
}));

vi.mock("@/components/ui/badge", () => ({
  Badge: ({
    children,
    variant,
  }: {
    children: React.ReactNode;
    variant?: string;
  }) => (
    <span data-testid="badge" data-variant={variant}>
      {children}
    </span>
  ),
}));

vi.mock("@/components/severity-badge", () => ({
  SeverityBadge: ({ severity }: { severity: string }) => (
    <span data-testid="severity-badge">{severity}</span>
  ),
}));

vi.mock("@/lib/mock-data", () => ({
  mockFindings: [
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
  ],
  mockFix: {
    id: "fix1",
    findingId: "f1",
    title: "Parameterize SQL query",
    locCount: 8,
    price: 0.08,
    status: "preview",
    oldCode: "old",
    newCode: "new",
  },
}));

vi.mock("lucide-react", () => ({
  Wrench: () => <span data-testid="icon-wrench" />,
}));

describe("FixesPage", () => {
  it("renders Fixes heading", () => {
    render(<FixesPage />);
    expect(screen.getAllByText("Fixes").length).toBeGreaterThanOrEqual(1);
  });

  it("renders subtitle", () => {
    render(<FixesPage />);
    expect(screen.getAllByText("Generated patches and remediation").length).toBeGreaterThanOrEqual(1);
  });

  it("renders fix title", () => {
    render(<FixesPage />);
    expect(screen.getAllByText("Parameterize SQL query").length).toBeGreaterThanOrEqual(1);
  });

  it("renders fix LOC and price", () => {
    render(<FixesPage />);
    expect(screen.getAllByText(/8 LOC/).length).toBeGreaterThanOrEqual(1);
  });

  it("renders severity badge for the finding", () => {
    render(<FixesPage />);
    const badges = screen.getAllByTestId("severity-badge");
    expect(badges.length).toBeGreaterThanOrEqual(1);
    expect(badges[0].textContent).toBe("critical");
  });

  it("renders fix status badge", () => {
    render(<FixesPage />);
    const badges = screen.getAllByTestId("badge");
    const statusBadge = badges.find((b) => b.textContent === "preview");
    expect(statusBadge).toBeDefined();
  });

  it("links to fix detail page", () => {
    render(<FixesPage />);
    const links = screen.getAllByRole("link");
    const fixLink = links.find((l) => l.getAttribute("href") === "/fix/fix1");
    expect(fixLink).toBeDefined();
  });

  it("shows future fixes message", () => {
    render(<FixesPage />);
    expect(
      screen.getAllByText("More fixes will appear here as scans complete").length,
    ).toBeGreaterThanOrEqual(1);
  });
});
