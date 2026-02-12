import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Monitor } from "./Monitor";
import { useAppStore } from "@/lib/store";

const { mockInvoke } = vi.hoisted(() => ({
  mockInvoke: vi.fn(),
}));

vi.mock("@tauri-apps/api", () => ({
  core: { invoke: mockInvoke },
  event: {
    listen: vi.fn().mockResolvedValue(() => {}),
    emit: vi.fn().mockResolvedValue(undefined),
  },
}));

describe("Monitor", () => {
  beforeEach(() => {
    mockInvoke.mockReset();
    useAppStore.setState({
      protectionStatus: {
        mode: "disabled",
        monitors_running: [],
        started_at: null,
        events_today: 0,
        threats_blocked_today: 0,
      },
      liveEvents: [],
      trackedProcesses: [],
      networkConnections: [],
    });
  });

  it("renders the Live Monitor heading", () => {
    render(<Monitor />);
    expect(screen.getByText("Live Monitor")).toBeInTheDocument();
  });

  it("renders stat cards", () => {
    render(<Monitor />);
    expect(screen.getByText("Protection")).toBeInTheDocument();
    expect(screen.getByText("Events Today")).toBeInTheDocument();
    expect(screen.getByText("Threats Blocked")).toBeInTheDocument();
    expect(screen.getByText("Active Monitors")).toBeInTheDocument();
  });

  it("shows empty event feed message", () => {
    render(<Monitor />);
    expect(screen.getByText("No events yet. Start monitoring to see activity.")).toBeInTheDocument();
  });

  it("renders the Live Event Feed section", () => {
    render(<Monitor />);
    expect(screen.getByText("Live Event Feed")).toBeInTheDocument();
  });

  it("renders Tracked Processes section", () => {
    render(<Monitor />);
    expect(screen.getByText("Tracked Processes")).toBeInTheDocument();
    expect(screen.getByText("No tracked processes.")).toBeInTheDocument();
  });

  it("renders Network Connections section", () => {
    render(<Monitor />);
    expect(screen.getByText("Network Connections")).toBeInTheDocument();
    expect(screen.getByText("No active connections.")).toBeInTheDocument();
  });

  it("shows protection mode in stat card", () => {
    useAppStore.setState({
      protectionStatus: {
        mode: "active",
        monitors_running: ["process", "network"],
        started_at: "2025-01-15T10:00:00Z",
        events_today: 42,
        threats_blocked_today: 3,
      },
    });
    render(<Monitor />);
    expect(screen.getByText("active")).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("renders tracked processes in table", () => {
    useAppStore.setState({
      trackedProcesses: [
        { pid: 1234, name: "agent-proc", cmdline: "./agent", risk_score: 0.7, status: "running", started_at: "2025-01-15T10:00:00Z" },
      ],
    });
    render(<Monitor />);
    expect(screen.getByText("1234")).toBeInTheDocument();
    expect(screen.getByText("agent-proc")).toBeInTheDocument();
    expect(screen.getByText("0.70")).toBeInTheDocument();
  });

  it("renders network connections in table", () => {
    useAppStore.setState({
      networkConnections: [
        { remote_addr: "10.0.0.1", port: 443, protocol: "TCP", bytes_sent: 2048, bytes_received: 4096, risk_score: 0.3, pid: 1234, process_name: "curl" },
      ],
    });
    render(<Monitor />);
    expect(screen.getByText("10.0.0.1")).toBeInTheDocument();
    expect(screen.getByText("443")).toBeInTheDocument();
    expect(screen.getByText("TCP")).toBeInTheDocument();
    expect(screen.getByText("2.0KB")).toBeInTheDocument();
  });
});
