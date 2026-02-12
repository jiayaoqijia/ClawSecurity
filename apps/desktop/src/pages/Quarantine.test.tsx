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

  it("renders table headers", () => {
    render(<Quarantine />);
    expect(screen.getByText("PID")).toBeInTheDocument();
    expect(screen.getByText("Process")).toBeInTheDocument();
    expect(screen.getByText("Reason")).toBeInTheDocument();
    expect(screen.getByText("Action")).toBeInTheDocument();
    expect(screen.getByText("Time")).toBeInTheDocument();
    expect(screen.getByText("Status")).toBeInTheDocument();
  });

  it("renders quarantine entries", () => {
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
  });

  it("shows Released status for released entries", () => {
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
    expect(screen.getByText("Released")).toBeInTheDocument();
  });
});
