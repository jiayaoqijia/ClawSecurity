import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Sidebar } from "./sidebar";

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => <img {...props} />,
}));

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

vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({
    user: null,
    token: null,
    isLoading: false,
    login: () => {},
    logout: () => {},
    setSession: () => {},
  }),
}));

const navHrefs = [
  "/dashboard",
  "/scans",
  "/fixes",
  "/monitor",
  "/advisories",
  "/skills",
  "/pricing",
  "/billing",
  "/integrations",
  "/schedules",
  "/settings",
];

describe("Sidebar", () => {
  it("renders correct link hrefs", () => {
    render(<Sidebar />);
    const links = screen.getAllByRole("link");
    const hrefs = links.map((link) => link.getAttribute("href"));
    for (const href of navHrefs) {
      expect(hrefs).toContain(href);
    }
  });

});
