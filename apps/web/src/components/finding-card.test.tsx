import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { FindingCard } from "./finding-card";
import type { Finding } from "@/lib/types";

vi.mock("@/components/ui/card", () => ({
  Card: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
  CardContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardHeader: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
  CardTitle: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <h2 className={className}>{children}</h2>
  ),
}));

vi.mock("@/components/severity-badge", () => ({
  SeverityBadge: ({ severity }: { severity: string }) => (
    <span data-testid="severity-badge">{severity}</span>
  ),
}));

vi.mock("lucide-react", () => ({
  FileCode: () => <span data-testid="icon-file" />,
  MapPin: () => <span data-testid="icon-pin" />,
}));

const makeFinding = (overrides: Partial<Finding> = {}): Finding => ({
  id: "f1",
  title: "SQL Injection",
  severity: "critical",
  file: "src/db.ts",
  line: 42,
  engine: "Semgrep",
  owasp: "A03:2021",
  description: "SQL injection vulnerability found",
  ...overrides,
});

describe("FindingCard", () => {
  beforeEach(() => {
    cleanup();
  });

  it("renders finding title", () => {
    render(<FindingCard finding={makeFinding()} />);
    expect(screen.getByText("SQL Injection")).toBeDefined();
  });

  it("renders finding description", () => {
    render(<FindingCard finding={makeFinding()} />);
    expect(screen.getByText("SQL injection vulnerability found")).toBeDefined();
  });

  it("renders file path", () => {
    render(<FindingCard finding={makeFinding()} />);
    expect(screen.getByText("src/db.ts")).toBeDefined();
  });

  it("renders line number", () => {
    render(<FindingCard finding={makeFinding({ line: 99 })} />);
    expect(screen.getByText("Line 99")).toBeDefined();
  });

  it("renders engine name", () => {
    render(<FindingCard finding={makeFinding({ engine: "Trivy" })} />);
    expect(screen.getByText("Trivy")).toBeDefined();
  });

  it("renders severity badge with correct severity", () => {
    render(<FindingCard finding={makeFinding({ severity: "high" })} />);
    const badge = screen.getByTestId("severity-badge");
    expect(badge.textContent).toBe("high");
  });

  it("renders critical severity", () => {
    render(<FindingCard finding={makeFinding({ severity: "critical" })} />);
    expect(screen.getByTestId("severity-badge").textContent).toBe("critical");
  });

  it("renders medium severity", () => {
    render(<FindingCard finding={makeFinding({ severity: "medium" })} />);
    expect(screen.getByTestId("severity-badge").textContent).toBe("medium");
  });

  it("renders low severity", () => {
    render(<FindingCard finding={makeFinding({ severity: "low" })} />);
    expect(screen.getByTestId("severity-badge").textContent).toBe("low");
  });
});
