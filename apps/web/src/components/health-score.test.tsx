import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { HealthScore } from "./health-score";

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="responsive-container">{children}</div>
  ),
  PieChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="pie-chart">{children}</div>
  ),
  Pie: ({
    data,
    children,
  }: {
    data: Array<{ name: string; value: number }>;
    children: React.ReactNode;
    cx?: string;
    cy?: string;
    startAngle?: number;
    endAngle?: number;
    innerRadius?: number;
    outerRadius?: number;
    paddingAngle?: number;
    dataKey?: string;
    stroke?: string;
  }) => (
    <div data-testid="pie" data-score={data[0]?.value} data-remaining={data[1]?.value}>
      {children}
    </div>
  ),
  Cell: ({ fill }: { fill: string }) => <div data-testid="cell" data-fill={fill} />,
  Label: ({ value }: { value: number; position?: string; className?: string }) => (
    <span data-testid="label">{value}</span>
  ),
}));

describe("HealthScore", () => {
  beforeEach(() => {
    cleanup();
  });

  it("renders the score value", () => {
    render(<HealthScore score={85} />);
    expect(screen.getByTestId("label").textContent).toBe("85");
  });

  it("calculates remaining value correctly", () => {
    render(<HealthScore score={75} />);
    const pie = screen.getByTestId("pie");
    expect(pie.getAttribute("data-score")).toBe("75");
    expect(pie.getAttribute("data-remaining")).toBe("25");
  });

  it("uses green color for high scores (>= 80)", () => {
    render(<HealthScore score={90} />);
    const cells = screen.getAllByTestId("cell");
    expect(cells[0].getAttribute("data-fill")).toBe("hsl(142, 76%, 36%)");
  });

  it("uses yellow color for medium scores (60-79)", () => {
    render(<HealthScore score={65} />);
    const cells = screen.getAllByTestId("cell");
    expect(cells[0].getAttribute("data-fill")).toBe("hsl(45, 93%, 47%)");
  });

  it("uses red color for low scores (< 60)", () => {
    render(<HealthScore score={30} />);
    const cells = screen.getAllByTestId("cell");
    expect(cells[0].getAttribute("data-fill")).toBe("hsl(0, 84%, 60%)");
  });

  it("handles score of 100", () => {
    render(<HealthScore score={100} />);
    const pie = screen.getByTestId("pie");
    expect(pie.getAttribute("data-score")).toBe("100");
    expect(pie.getAttribute("data-remaining")).toBe("0");
  });

  it("handles score of 0", () => {
    render(<HealthScore score={0} />);
    const pie = screen.getByTestId("pie");
    expect(pie.getAttribute("data-score")).toBe("0");
    expect(pie.getAttribute("data-remaining")).toBe("100");
  });
});
