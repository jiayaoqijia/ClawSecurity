import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Sidebar } from "./sidebar";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
    className?: string;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

vi.mock("@/lib/utils", () => ({
  cn: (...inputs: string[]) => inputs.filter(Boolean).join(" "),
}));

const navLabels = [
  "Dashboard",
  "Scans",
  "Fixes",
  "Monitor",
  "Pricing",
  "Billing",
  "Integrations",
  "Schedules",
  "Settings",
];

const navHrefs = [
  "/dashboard",
  "/scans",
  "/fixes",
  "/monitor",
  "/pricing",
  "/billing",
  "/integrations",
  "/schedules",
  "/settings",
];

describe("Sidebar", () => {
  it("renders the ClawSecurity brand name", () => {
    render(<Sidebar />);
    expect(screen.getAllByText("ClawSecurity").length).toBeGreaterThanOrEqual(1);
  });

  it("renders all navigation labels", () => {
    render(<Sidebar />);
    for (const label of navLabels) {
      expect(screen.getAllByText(label).length).toBeGreaterThanOrEqual(1);
    }
  });

  it("renders correct link hrefs", () => {
    render(<Sidebar />);
    const links = screen.getAllByRole("link");
    const hrefs = links.map((link) => link.getAttribute("href"));
    for (const href of navHrefs) {
      expect(hrefs).toContain(href);
    }
  });

  it("has correct link text matching labels", () => {
    render(<Sidebar />);
    for (const label of navLabels) {
      const matchingLinks = screen
        .getAllByRole("link")
        .filter((el) => el.textContent?.includes(label));
      expect(matchingLinks.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("renders at least 9 navigation links", () => {
    render(<Sidebar />);
    const links = screen.getAllByRole("link");
    expect(links.length).toBeGreaterThanOrEqual(9);
  });
});
