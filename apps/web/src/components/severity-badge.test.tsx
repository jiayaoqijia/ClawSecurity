import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { SeverityBadge } from "./severity-badge";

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

vi.mock("@/lib/utils", () => ({
  cn: (...inputs: (string | undefined)[]) => inputs.filter(Boolean).join(" "),
}));

describe("SeverityBadge", () => {
  beforeEach(() => {
    cleanup();
  });

  it("renders Critical label for critical severity", () => {
    render(<SeverityBadge severity="critical" />);
    expect(screen.getByText("Critical")).toBeDefined();
  });

  it("renders High label for high severity", () => {
    render(<SeverityBadge severity="high" />);
    expect(screen.getByText("High")).toBeDefined();
  });

  it("renders Medium label for medium severity", () => {
    render(<SeverityBadge severity="medium" />);
    expect(screen.getByText("Medium")).toBeDefined();
  });

  it("renders Low label for low severity", () => {
    render(<SeverityBadge severity="low" />);
    expect(screen.getByText("Low")).toBeDefined();
  });

  it("applies red class for critical severity", () => {
    render(<SeverityBadge severity="critical" />);
    const badge = screen.getByText("Critical").closest("[data-testid='badge']")!;
    expect(badge.className).toContain("bg-red-600");
  });

  it("applies orange class for high severity", () => {
    render(<SeverityBadge severity="high" />);
    const badge = screen.getByText("High").closest("[data-testid='badge']")!;
    expect(badge.className).toContain("bg-orange-500");
  });

  it("applies yellow class for medium severity", () => {
    render(<SeverityBadge severity="medium" />);
    const badge = screen.getByText("Medium").closest("[data-testid='badge']")!;
    expect(badge.className).toContain("bg-yellow-500");
  });

  it("applies blue class for low severity", () => {
    render(<SeverityBadge severity="low" />);
    const badge = screen.getByText("Low").closest("[data-testid='badge']")!;
    expect(badge.className).toContain("bg-blue-400");
  });

  it("accepts additional className", () => {
    render(<SeverityBadge severity="critical" className="extra-class" />);
    const badge = screen.getByText("Critical").closest("[data-testid='badge']")!;
    expect(badge.className).toContain("extra-class");
  });
});
