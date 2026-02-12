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
});
