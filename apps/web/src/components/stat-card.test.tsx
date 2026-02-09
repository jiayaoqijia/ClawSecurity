import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { StatCard } from "./stat-card";

vi.mock("@/components/ui/card", () => ({
  Card: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div data-testid="stat-card" className={className}>{children}</div>
  ),
  CardContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardHeader: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
  CardTitle: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <h2 className={className}>{children}</h2>
  ),
}));

vi.mock("@/lib/utils", () => ({
  cn: (...inputs: (string | undefined)[]) => inputs.filter(Boolean).join(" "),
}));

const MockIcon = (props: { className?: string }) => (
  <span data-testid="stat-icon" className={props.className} />
);

describe("StatCard", () => {
  beforeEach(() => {
    cleanup();
  });

  it("renders the title", () => {
    render(<StatCard title="Total Scans" value={42} icon={MockIcon} />);
    expect(screen.getByText("Total Scans")).toBeDefined();
  });

  it("renders a numeric value", () => {
    render(<StatCard title="Findings" value={42} icon={MockIcon} />);
    expect(screen.getByText("42")).toBeDefined();
  });

  it("renders a string value", () => {
    render(<StatCard title="Rate" value="$0.01/LOC" icon={MockIcon} />);
    expect(screen.getByText("$0.01/LOC")).toBeDefined();
  });

  it("renders the icon", () => {
    render(<StatCard title="Test" value={0} icon={MockIcon} />);
    expect(screen.getByTestId("stat-icon")).toBeDefined();
  });

  it("renders description when provided", () => {
    render(
      <StatCard
        title="Scans"
        value={10}
        description="Last 30 days"
        icon={MockIcon}
      />,
    );
    expect(screen.getByText("Last 30 days")).toBeDefined();
  });

  it("does not render description when not provided", () => {
    const { container } = render(<StatCard title="Scans" value={10} icon={MockIcon} />);
    expect(container.querySelector("p")).toBeNull();
  });

  it("applies custom className to card", () => {
    render(
      <StatCard
        title="Test"
        value={0}
        icon={MockIcon}
        className="custom-class"
      />,
    );
    const card = screen.getByTestId("stat-card");
    expect(card.className).toContain("custom-class");
  });

  it("applies custom iconClassName", () => {
    render(
      <StatCard
        title="Test"
        value={0}
        icon={MockIcon}
        iconClassName="text-green-500"
      />,
    );
    const icon = screen.getByTestId("stat-icon");
    expect(icon.className).toContain("text-green-500");
  });
});
