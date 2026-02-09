import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SeverityBadge } from "./SeverityBadge";

describe("SeverityBadge", () => {
  it("renders critical with red background", () => {
    render(<SeverityBadge severity="critical" />);
    const badge = screen.getByText("CRITICAL");
    expect(badge).toBeInTheDocument();
    expect(badge.className).toContain("bg-red-600");
  });

  it("renders high with orange background", () => {
    render(<SeverityBadge severity="high" />);
    const badge = screen.getByText("HIGH");
    expect(badge).toBeInTheDocument();
    expect(badge.className).toContain("bg-orange-500");
  });

  it("renders medium with yellow background", () => {
    render(<SeverityBadge severity="medium" />);
    const badge = screen.getByText("MEDIUM");
    expect(badge).toBeInTheDocument();
    expect(badge.className).toContain("bg-yellow-500");
  });

  it("renders low with blue background", () => {
    render(<SeverityBadge severity="low" />);
    const badge = screen.getByText("LOW");
    expect(badge).toBeInTheDocument();
    expect(badge.className).toContain("bg-blue-500");
  });

  it("uppercases the severity text", () => {
    render(<SeverityBadge severity="high" />);
    expect(screen.getByText("HIGH")).toBeInTheDocument();
  });

  it("renders unknown severity with fallback zinc color", () => {
    render(<SeverityBadge severity="info" />);
    const badge = screen.getByText("INFO");
    expect(badge.className).toContain("bg-zinc-600");
  });
});
