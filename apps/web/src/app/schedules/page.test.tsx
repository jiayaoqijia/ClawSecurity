import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import SchedulesPage from "./page";

const mockUseSchedules = vi.fn();

vi.mock("@/lib/hooks/use-schedules", () => ({
  useSchedules: (...args: unknown[]) => mockUseSchedules(...args),
}));

vi.mock("@/lib/utils", () => ({
  cn: (...inputs: string[]) => inputs.filter(Boolean).join(" "),
}));

vi.mock("@/components/ui/card", () => ({
  Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardContent: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CardHeader: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CardTitle: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <h2 className={className}>{children}</h2>,
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    ...props
  }: {
    children: React.ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    className?: string;
    variant?: string;
    size?: string;
    asChild?: boolean;
  }) => {
    if (props.asChild) {
      return <>{children}</>;
    }
    return <button {...props}>{children}</button>;
  },
}));

vi.mock("@/components/ui/input", () => ({
  Input: (props: Record<string, unknown>) => <input {...props} />,
}));

vi.mock("@/components/ui/badge", () => ({
  Badge: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
    variant?: string;
  }) => <span className={className}>{children}</span>,
}));

vi.mock("@/components/ui/skeleton", () => ({
  Skeleton: ({ className }: { className?: string }) => (
    <div data-testid="skeleton" className={className} />
  ),
}));

vi.mock("@/components/ui/table", () => ({
  Table: ({ children }: { children: React.ReactNode }) => (
    <table>{children}</table>
  ),
  TableBody: ({ children }: { children: React.ReactNode }) => (
    <tbody>{children}</tbody>
  ),
  TableCell: ({ children }: { children: React.ReactNode }) => (
    <td>{children}</td>
  ),
  TableHead: ({ children }: { children: React.ReactNode }) => (
    <th>{children}</th>
  ),
  TableHeader: ({ children }: { children: React.ReactNode }) => (
    <thead>{children}</thead>
  ),
  TableRow: ({ children }: { children: React.ReactNode }) => (
    <tr>{children}</tr>
  ),
}));

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DialogContent: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dialog-content">{children}</div>
  ),
  DialogDescription: ({ children }: { children: React.ReactNode }) => (
    <p>{children}</p>
  ),
  DialogFooter: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DialogHeader: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  DialogTitle: ({ children }: { children: React.ReactNode }) => (
    <h3>{children}</h3>
  ),
  DialogTrigger: ({
    children,
  }: {
    children: React.ReactNode;
    asChild?: boolean;
  }) => <div>{children}</div>,
}));

describe("SchedulesPage", () => {
  it("renders schedules heading", () => {
    mockUseSchedules.mockReturnValue({
      schedules: [],
      createSchedule: vi.fn(),
      updateSchedule: vi.fn(),
      deleteSchedule: vi.fn(),
      loading: false,
      error: null,
    });
    render(<SchedulesPage />);
    expect(
      screen.getAllByText("Schedules").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("shows empty state when no schedules exist", () => {
    mockUseSchedules.mockReturnValue({
      schedules: [],
      createSchedule: vi.fn(),
      updateSchedule: vi.fn(),
      deleteSchedule: vi.fn(),
      loading: false,
      error: null,
    });
    render(<SchedulesPage />);
    expect(
      screen.getAllByText(
        "No schedules configured. Create a schedule to run scans automatically.",
      ).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders create schedule button", () => {
    mockUseSchedules.mockReturnValue({
      schedules: [],
      createSchedule: vi.fn(),
      updateSchedule: vi.fn(),
      deleteSchedule: vi.fn(),
      loading: false,
      error: null,
    });
    render(<SchedulesPage />);
    expect(
      screen.getAllByText("Create Schedule").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("shows loading skeleton while loading", () => {
    mockUseSchedules.mockReturnValue({
      schedules: [],
      createSchedule: vi.fn(),
      updateSchedule: vi.fn(),
      deleteSchedule: vi.fn(),
      loading: true,
      error: null,
    });
    render(<SchedulesPage />);
    const skeletons = screen.getAllByTestId("skeleton");
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("shows error state when API is unavailable", () => {
    mockUseSchedules.mockReturnValue({
      schedules: [],
      createSchedule: vi.fn(),
      updateSchedule: vi.fn(),
      deleteSchedule: vi.fn(),
      loading: false,
      error: "API error",
    });
    render(<SchedulesPage />);
    expect(
      screen.getAllByText("Using cached data. API unavailable.").length,
    ).toBeGreaterThanOrEqual(1);
  });
});
