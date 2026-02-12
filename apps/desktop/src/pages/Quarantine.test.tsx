import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Quarantine } from "./Quarantine";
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

describe("Quarantine", () => {
  beforeEach(() => {
    mockInvoke.mockReset();
    useAppStore.setState({
      quarantineLog: [],
    });
  });

  it("renders the Quarantine heading", () => {
    render(<Quarantine />);
    expect(screen.getByText("Quarantine")).toBeInTheDocument();
  });

  it("shows empty state when no quarantined processes", () => {
    render(<Quarantine />);
    expect(screen.getByText("No quarantined processes.")).toBeInTheDocument();
  });

  it("renders table headers including Actions", () => {
    render(<Quarantine />);
    expect(screen.getByText("PID")).toBeInTheDocument();
    expect(screen.getByText("Process")).toBeInTheDocument();
    expect(screen.getByText("Reason")).toBeInTheDocument();
    expect(screen.getAllByText("Action").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Time")).toBeInTheDocument();
    expect(screen.getAllByText("Status").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Actions")).toBeInTheDocument();
  });

  it("renders active quarantine entries with Resume and Kill buttons", () => {
    useAppStore.setState({
      quarantineLog: [
        {
          id: 1,
          pid: 5678,
          process_name: "malicious-proc",
          cmdline: "./malicious-proc --attack",
          reason: "High risk score",
          action: "suspended",
          timestamp: new Date().toISOString(),
          released: false,
        },
      ],
    });
    render(<Quarantine />);
    expect(screen.getByText("5678")).toBeInTheDocument();
    expect(screen.getByText("malicious-proc")).toBeInTheDocument();
    expect(screen.getByText("High risk score")).toBeInTheDocument();
    expect(screen.getByText("suspended")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Resume")).toBeInTheDocument();
    expect(screen.getByText("Kill")).toBeInTheDocument();
  });

  it("shows Released entries in History section", () => {
    useAppStore.setState({
      quarantineLog: [
        {
          id: 2,
          pid: 9999,
          process_name: "safe-proc",
          cmdline: "./safe-proc",
          reason: "False positive",
          action: "released",
          timestamp: new Date().toISOString(),
          released: true,
        },
      ],
    });
    render(<Quarantine />);
    expect(screen.getByText("History")).toBeInTheDocument();
    expect(screen.getByText("Released")).toBeInTheDocument();
  });

  it("shows Killed entries in History section", () => {
    useAppStore.setState({
      quarantineLog: [
        {
          id: 3,
          pid: 8888,
          process_name: "bad-proc",
          cmdline: "./bad-proc",
          reason: "Malicious behavior",
          action: "killed",
          timestamp: new Date().toISOString(),
          released: false,
        },
      ],
    });
    render(<Quarantine />);
    expect(screen.getByText("History")).toBeInTheDocument();
    expect(screen.getByText("Killed")).toBeInTheDocument();
  });
});
