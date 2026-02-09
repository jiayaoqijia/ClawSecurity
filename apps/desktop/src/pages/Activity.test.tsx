import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { Activity } from "./Activity";
import { useAppStore } from "@/lib/store";
import type { ActivityLogEntry } from "@/lib/api";

function makeEntry(overrides: Partial<ActivityLogEntry> = {}): ActivityLogEntry {
  return {
    id: 1,
    timestamp: "2025-01-15T10:30:00Z",
    agent_name: "claude-agent",
    pid: 12345,
    action: "exec",
    target: "/usr/bin/curl",
    risk_score: 0.5,
    blocked: false,
    ...overrides,
  };
}

describe("Activity", () => {
  beforeEach(() => {
    useAppStore.setState({
      activity: [],
    });
  });

  it("renders the Agent Activity heading", () => {
    render(<Activity />);
    expect(screen.getByText("Agent Activity")).toBeInTheDocument();
  });

  it("shows empty state when no activity", () => {
    render(<Activity />);
    expect(
      screen.getByText("No agent activity recorded yet."),
    ).toBeInTheDocument();
  });

  it("renders table headers when activity exists", () => {
    useAppStore.setState({ activity: [makeEntry()] });
    render(<Activity />);
    expect(screen.getByText("Timestamp")).toBeInTheDocument();
    expect(screen.getByText("Agent")).toBeInTheDocument();
    expect(screen.getByText("PID")).toBeInTheDocument();
    expect(screen.getByText("Action")).toBeInTheDocument();
    expect(screen.getByText("Target")).toBeInTheDocument();
    expect(screen.getByText("Risk")).toBeInTheDocument();
    expect(screen.getByText("Status")).toBeInTheDocument();
  });

  it("renders activity rows with data", () => {
    useAppStore.setState({
      activity: [
        makeEntry({ id: 1, agent_name: "agent-1", action: "exec" }),
        makeEntry({ id: 2, agent_name: "agent-2", action: "file_write" }),
      ],
    });
    render(<Activity />);
    expect(screen.getByText("agent-1")).toBeInTheDocument();
    expect(screen.getByText("agent-2")).toBeInTheDocument();
    expect(screen.getByText("exec")).toBeInTheDocument();
    expect(screen.getByText("file_write")).toBeInTheDocument();
  });

  it("renders timestamp in activity row", () => {
    useAppStore.setState({
      activity: [makeEntry({ timestamp: "2025-06-01T12:00:00Z" })],
    });
    render(<Activity />);
    expect(screen.getByText("2025-06-01T12:00:00Z")).toBeInTheDocument();
  });

  it("renders risk score formatted to 2 decimal places", () => {
    useAppStore.setState({
      activity: [makeEntry({ risk_score: 0.75 })],
    });
    render(<Activity />);
    expect(screen.getByText("0.75")).toBeInTheDocument();
  });

  it("renders BLOCKED indicator for blocked entries", () => {
    useAppStore.setState({
      activity: [makeEntry({ blocked: true })],
    });
    render(<Activity />);
    expect(screen.getByText("BLOCKED")).toBeInTheDocument();
  });
});
