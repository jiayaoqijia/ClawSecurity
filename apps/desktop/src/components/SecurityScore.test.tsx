import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SecurityScore } from "./SecurityScore";

describe("SecurityScore", () => {
  it("renders the score value", () => {
    render(<SecurityScore score={85} />);
    expect(screen.getByText("85")).toBeInTheDocument();
  });

  it("renders the 'Security Score' label", () => {
    render(<SecurityScore score={50} />);
    expect(screen.getByText("Security Score")).toBeInTheDocument();
  });

  it("clamps score to 0 minimum", () => {
    render(<SecurityScore score={-10} />);
    expect(screen.getByText("0")).toBeInTheDocument();
  });

  it("clamps score to 100 maximum", () => {
    render(<SecurityScore score={150} />);
    expect(screen.getByText("100")).toBeInTheDocument();
  });

  it("renders SVG with two circles", () => {
    const { container } = render(<SecurityScore score={50} />);
    const circles = container.querySelectorAll("circle");
    expect(circles).toHaveLength(2);
  });

  it("applies green color class for high score (>=80)", () => {
    const { container } = render(<SecurityScore score={90} />);
    const scoreText = screen.getByText("90");
    expect(scoreText.className).toContain("text-green-400");
    // Check stroke on the progress circle
    const circles = container.querySelectorAll("circle");
    expect(circles[1]!.getAttribute("class")).toContain("stroke-green-400");
  });

  it("applies yellow color class for moderate score (60-79)", () => {
    const { container } = render(<SecurityScore score={65} />);
    const scoreText = screen.getByText("65");
    expect(scoreText.className).toContain("text-yellow-400");
    const circles = container.querySelectorAll("circle");
    expect(circles[1]!.getAttribute("class")).toContain("stroke-yellow-400");
  });

  it("applies orange color class for low score (40-59)", () => {
    const { container } = render(<SecurityScore score={45} />);
    const scoreText = screen.getByText("45");
    expect(scoreText.className).toContain("text-orange-400");
    const circles = container.querySelectorAll("circle");
    expect(circles[1]!.getAttribute("class")).toContain("stroke-orange-400");
  });

  it("applies red color class for very low score (<40)", () => {
    const { container } = render(<SecurityScore score={20} />);
    const scoreText = screen.getByText("20");
    expect(scoreText.className).toContain("text-red-400");
    const circles = container.querySelectorAll("circle");
    expect(circles[1]!.getAttribute("class")).toContain("stroke-red-400");
  });

  it("renders score 0 with red color", () => {
    render(<SecurityScore score={0} />);
    const scoreText = screen.getByText("0");
    expect(scoreText.className).toContain("text-red-400");
  });

  it("renders score 100 with green color", () => {
    render(<SecurityScore score={100} />);
    const scoreText = screen.getByText("100");
    expect(scoreText.className).toContain("text-green-400");
  });
});
