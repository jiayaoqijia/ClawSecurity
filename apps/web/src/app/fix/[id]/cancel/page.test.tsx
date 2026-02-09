import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import FixCancelPage from "./page";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "fix-456" }),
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
  Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardContent: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CardHeader: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CardTitle: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <h2 className={className}>{children}</h2>
  ),
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    asChild,
  }: {
    children: React.ReactNode;
    asChild?: boolean;
    variant?: string;
  }) => (asChild ? <>{children}</> : <button>{children}</button>),
}));

vi.mock("lucide-react", () => ({
  XCircle: () => <span data-testid="icon-x" />,
}));

describe("FixCancelPage", () => {
  it("renders Payment Cancelled heading", () => {
    render(<FixCancelPage />);
    expect(screen.getAllByText("Payment Cancelled").length).toBeGreaterThanOrEqual(1);
  });

  it("shows no charges message", () => {
    render(<FixCancelPage />);
    expect(
      screen.getAllByText("Your payment was cancelled. No charges were made.").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("has link to try again", () => {
    render(<FixCancelPage />);
    const links = screen.getAllByRole("link");
    const tryAgainLink = links.find((l) => l.getAttribute("href") === "/fix/fix-456");
    expect(tryAgainLink).toBeDefined();
  });

  it("has link back to dashboard", () => {
    render(<FixCancelPage />);
    const links = screen.getAllByRole("link");
    const dashLink = links.find((l) => l.getAttribute("href") === "/dashboard");
    expect(dashLink).toBeDefined();
  });

  it("renders the cancel icon", () => {
    render(<FixCancelPage />);
    const icons = screen.getAllByTestId("icon-x");
    expect(icons.length).toBeGreaterThanOrEqual(1);
  });
});
