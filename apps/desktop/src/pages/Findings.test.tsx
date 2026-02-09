import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Findings } from "./Findings";
import { useAppStore } from "@/lib/store";
import type { LocalFinding } from "@/lib/api";

// Mock the api module to prevent actual Tauri invocations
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

function makeFinding(overrides: Partial<LocalFinding> = {}): LocalFinding {
  return {
    id: "f-1",
    scan_id: null,
    source: "watcher",
    engine: "semgrep",
    rule_id: "xss",
    severity: "high",
    file_path: "app.ts",
    line_number: 10,
    title: "XSS found",
    description: null,
    synced_at: null,
    dismissed: false,
    ...overrides,
  };
}

describe("Findings", () => {
  beforeEach(() => {
    mockInvoke.mockReset();
    useAppStore.setState({
      findings: [],
      severityFilter: "all",
      sourceFilter: "all",
      showDismissed: false,
    });
  });

  it("renders the Findings heading", () => {
    render(<Findings />);
    expect(screen.getByText("Findings")).toBeInTheDocument();
  });

  it("shows empty state when no findings match", () => {
    render(<Findings />);
    expect(
      screen.getByText("No findings match the current filters."),
    ).toBeInTheDocument();
  });

  it("shows count of filtered vs total findings", () => {
    useAppStore.setState({
      findings: [
        makeFinding({ id: "1" }),
        makeFinding({ id: "2", dismissed: true }),
      ],
    });
    render(<Findings />);
    // 1 non-dismissed out of 2 total
    expect(screen.getByText("1 of 2")).toBeInTheDocument();
  });

  it("renders finding cards for non-dismissed findings", () => {
    useAppStore.setState({
      findings: [
        makeFinding({ id: "1", title: "XSS vulnerability" }),
        makeFinding({ id: "2", title: "SQL injection", dismissed: true }),
      ],
    });
    render(<Findings />);
    expect(screen.getByText("XSS vulnerability")).toBeInTheDocument();
    expect(screen.queryByText("SQL injection")).not.toBeInTheDocument();
  });

  it("renders severity filter dropdown", () => {
    render(<Findings />);
    expect(screen.getByText("Severity:")).toBeInTheDocument();
    const selects = screen.getAllByRole("combobox");
    expect(selects.length).toBeGreaterThanOrEqual(1);
  });

  it("renders source filter dropdown", () => {
    render(<Findings />);
    expect(screen.getByText("Source:")).toBeInTheDocument();
  });

  it("filters by severity when changed", () => {
    useAppStore.setState({
      findings: [
        makeFinding({ id: "1", severity: "critical", title: "Critical bug" }),
        makeFinding({ id: "2", severity: "low", title: "Minor issue" }),
      ],
    });
    render(<Findings />);

    // Both visible initially
    expect(screen.getByText("Critical bug")).toBeInTheDocument();
    expect(screen.getByText("Minor issue")).toBeInTheDocument();

    // Change severity filter
    const selects = screen.getAllByRole("combobox");
    fireEvent.change(selects[0]!, { target: { value: "critical" } });

    expect(screen.getByText("Critical bug")).toBeInTheDocument();
    expect(screen.queryByText("Minor issue")).not.toBeInTheDocument();
  });

  it("filters by source when changed", () => {
    useAppStore.setState({
      findings: [
        makeFinding({ id: "1", source: "watcher", title: "Watcher finding" }),
        makeFinding({ id: "2", source: "network", title: "Network finding" }),
      ],
    });
    render(<Findings />);

    const selects = screen.getAllByRole("combobox");
    fireEvent.change(selects[1]!, { target: { value: "watcher" } });

    expect(screen.getByText("Watcher finding")).toBeInTheDocument();
    expect(screen.queryByText("Network finding")).not.toBeInTheDocument();
  });

  it("shows dismissed findings when checkbox toggled", () => {
    useAppStore.setState({
      findings: [
        makeFinding({ id: "1", title: "Active finding" }),
        makeFinding({ id: "2", title: "Dismissed finding", dismissed: true }),
      ],
    });
    render(<Findings />);

    expect(screen.queryByText("Dismissed finding")).not.toBeInTheDocument();

    const checkbox = screen.getByRole("checkbox");
    fireEvent.click(checkbox);

    expect(screen.getByText("Dismissed finding")).toBeInTheDocument();
  });

  it("renders Show dismissed checkbox label", () => {
    render(<Findings />);
    expect(screen.getByText("Show dismissed")).toBeInTheDocument();
  });
});
