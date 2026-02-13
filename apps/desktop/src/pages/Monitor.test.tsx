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
        { pid: 1234, ppid: 1, name: "agent-proc", cmdline: "./agent", exe_path: "/usr/bin/agent", start_time: null, cpu_usage: null, memory_bytes: null },
      ],
    });
    render(<Monitor />);
    expect(screen.getByText("1234")).toBeInTheDocument();
    expect(screen.getByText("agent-proc")).toBeInTheDocument();
    expect(screen.getByText("./agent")).toBeInTheDocument();
  });

  it("renders network connections in table", () => {
    useAppStore.setState({
      networkConnections: [
        { pid: 1234, process_name: "/usr/bin/curl", local_addr: "0.0.0.0", local_port: 52000, remote_addr: "10.0.0.1", remote_port: 443, protocol: "Tcp", state: "Established", bytes_sent: null, bytes_received: null, timestamp: "2025-01-15T10:00:00Z" },
      ],
    });
    render(<Monitor />);
    expect(screen.getByText("10.0.0.1")).toBeInTheDocument();
    expect(screen.getByText("443")).toBeInTheDocument();
    expect(screen.getByText("curl")).toBeInTheDocument();
    expect(screen.getByText("Established")).toBeInTheDocument();
  });
});
