import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Alerts } from "./Alerts";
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

describe("Alerts", () => {
  beforeEach(() => {
    mockInvoke.mockReset();
    useAppStore.setState({
      localAlerts: [],
    });
  });

  it("renders the Alerts heading", () => {
    render(<Alerts />);
    expect(screen.getByText("Alerts")).toBeInTheDocument();
  });

  it("renders severity count cards", () => {
    render(<Alerts />);
    // "Critical", "Threat", "Warning", "Info" appear in both dropdown options and count cards
    expect(screen.getAllByText("Critical").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Threat").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Warning").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Info").length).toBeGreaterThanOrEqual(1);
  });

  it("shows empty state when no alerts", () => {
    render(<Alerts />);
    expect(screen.getByText("No alerts match the current filter.")).toBeInTheDocument();
  });

  it("renders alert cards when alerts exist", () => {
    useAppStore.setState({
      localAlerts: [
        {
          id: "a-1",
          event_type: "process_suspicious",
          severity: "critical",
          source: "process",
          title: "Suspicious process detected",
          description: "curl connecting to unknown host",
          pid: 1234,
          process_name: "curl",
          file_path: null,
          remote_addr: "10.0.0.1",
          risk_score: 0.9,
          action_taken: "blocked",
          acknowledged: false,
          created_at: "2025-01-15T10:30:00Z",
        },
      ],
    });
    render(<Alerts />);
    expect(screen.getByText("Suspicious process detected")).toBeInTheDocument();
    expect(screen.getByText("Acknowledge")).toBeInTheDocument();
    expect(screen.getByText("Details")).toBeInTheDocument();
  });

  it("shows Acknowledged label for acknowledged alerts", () => {
    useAppStore.setState({
      localAlerts: [
        {
          id: "a-2",
          event_type: "file_modified",
          severity: "warning",
          source: "watcher",
          title: "Config file modified",
          description: null,
          pid: null,
          process_name: null,
          file_path: "/etc/config",
          remote_addr: null,
          risk_score: 0.3,
          action_taken: null,
          acknowledged: true,
          created_at: "2025-01-15T11:00:00Z",
        },
      ],
    });
    render(<Alerts />);
    expect(screen.getByText("Acknowledged")).toBeInTheDocument();
    expect(screen.queryByText("Acknowledge")).not.toBeInTheDocument();
  });
});
