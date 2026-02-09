import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import MonitorPage from "./page";

const mockGetWorkers = vi.fn();
const mockGetPoolStatus = vi.fn();

vi.mock("@/lib/api", () => ({
  getWorkers: (...args: unknown[]) => mockGetWorkers(...args),
  getPoolStatus: (...args: unknown[]) => mockGetPoolStatus(...args),
}));

vi.mock("@/lib/utils", () => ({
  cn: (...inputs: string[]) => inputs.filter(Boolean).join(" "),
}));

vi.mock("@/components/ui/card", () => ({
  Card: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <div className={className}>{children}</div>,
  CardContent: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <div className={className}>{children}</div>,
  CardHeader: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <div className={className}>{children}</div>,
  CardTitle: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <h2 className={className}>{children}</h2>,
}));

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

vi.mock("@/components/worker-terminal", () => ({
  WorkerTerminal: ({
    websocketUrl,
  }: {
    lines: string[];
    websocketUrl?: string;
  }) => <div data-testid="worker-terminal" data-ws={websocketUrl ?? ""} />,
}));

vi.mock("lucide-react", () => ({
  Activity: () => <span data-testid="icon-activity" />,
  Cpu: () => <span data-testid="icon-cpu" />,
  HardDrive: () => <span data-testid="icon-harddrive" />,
  Clock: () => <span data-testid="icon-clock" />,
  Loader2: ({ className }: { className?: string }) => (
    <span data-testid="icon-loader" className={className} />
  ),
}));

describe("MonitorPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows loading spinner initially", () => {
    mockGetWorkers.mockReturnValue(new Promise(() => {}));
    mockGetPoolStatus.mockReturnValue(new Promise(() => {}));
    render(<MonitorPage />);
    expect(screen.getByTestId("icon-loader")).toBeDefined();
  });

  it("renders monitor heading after loading", async () => {
    mockGetWorkers.mockResolvedValue([]);
    mockGetPoolStatus.mockResolvedValue(null);
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(
      screen.getAllByText("Agent Monitor").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders worker cards after loading", async () => {
    mockGetWorkers.mockResolvedValue([
      {
        id: "w1",
        name: "Worker Alpha",
        status: "scanning",
        lastHeartbeat: new Date().toISOString(),
        capacity: { cpu: 45, mem: 512 },
        currentJobId: "job-123",
      },
      {
        id: "w2",
        name: "Worker Beta",
        status: "idle",
        lastHeartbeat: new Date().toISOString(),
        capacity: null,
        currentJobId: null,
      },
    ]);
    mockGetPoolStatus.mockResolvedValue({
      activeWorkers: 1,
      totalWorkers: 2,
      queueDepth: 3,
      avgScanTimeMs: 45000,
      utilization: 0.5,
    });
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(
      screen.getAllByText("Worker Alpha").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Worker Beta").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("shows empty state when no workers", async () => {
    mockGetWorkers.mockResolvedValue([]);
    mockGetPoolStatus.mockResolvedValue(null);
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(
      screen.getAllByText("No workers registered").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("shows error when API fails", async () => {
    mockGetWorkers.mockRejectedValue(new Error("Connection refused"));
    mockGetPoolStatus.mockRejectedValue(new Error("Connection refused"));
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(
      screen.getAllByText("Failed to fetch workers: Connection refused")
        .length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders system status section with pool stats", async () => {
    mockGetWorkers.mockResolvedValue([
      {
        id: "w1",
        name: "Worker Alpha",
        status: "scanning",
        lastHeartbeat: new Date().toISOString(),
        capacity: null,
        currentJobId: "job-1",
      },
    ]);
    mockGetPoolStatus.mockResolvedValue({
      activeWorkers: 1,
      totalWorkers: 1,
      queueDepth: 5,
      avgScanTimeMs: 30000,
      utilization: 0.8,
    });
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(screen.getAllByText("1/1").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("5").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("80%").length).toBeGreaterThanOrEqual(1);
  });

  it("shows worker job assignment text", async () => {
    mockGetWorkers.mockResolvedValue([
      {
        id: "w1",
        name: "Worker 1",
        status: "scanning",
        lastHeartbeat: null,
        capacity: null,
        currentJobId: "job-xyz",
      },
      {
        id: "w2",
        name: "Worker 2",
        status: "idle",
        lastHeartbeat: null,
        capacity: null,
        currentJobId: null,
      },
    ]);
    mockGetPoolStatus.mockResolvedValue(null);
    await act(async () => {
      render(<MonitorPage />);
    });
    expect(
      screen.getAllByText("Working on job-xyz").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("Waiting for assignment").length,
    ).toBeGreaterThanOrEqual(1);
  });
});
