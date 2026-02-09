import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import FixSuccessPage from "./page";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "fix-123" }),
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
  CheckCircle: () => <span data-testid="icon-check" />,
  Download: () => <span data-testid="icon-download" />,
}));

describe("FixSuccessPage", () => {
  it("renders Payment Successful heading", () => {
    render(<FixSuccessPage />);
    expect(screen.getAllByText("Payment Successful").length).toBeGreaterThanOrEqual(1);
  });

  it("shows patch ready message", () => {
    render(<FixSuccessPage />);
    expect(
      screen.getAllByText("Your security fix patch is ready for download.").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("has link to view fix patch", () => {
    render(<FixSuccessPage />);
    const links = screen.getAllByRole("link");
    const fixLink = links.find((l) => l.getAttribute("href") === "/fix/fix-123");
    expect(fixLink).toBeDefined();
  });

  it("has link back to dashboard", () => {
    render(<FixSuccessPage />);
    const links = screen.getAllByRole("link");
    const dashLink = links.find((l) => l.getAttribute("href") === "/dashboard");
    expect(dashLink).toBeDefined();
  });

  it("renders the success icon", () => {
    render(<FixSuccessPage />);
    const icons = screen.getAllByTestId("icon-check");
    expect(icons.length).toBeGreaterThanOrEqual(1);
  });
});
