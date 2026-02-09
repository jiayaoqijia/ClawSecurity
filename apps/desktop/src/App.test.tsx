import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { App } from "./App";
import { useAppStore } from "@/lib/store";

// Mock the api module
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

describe("App", () => {
  beforeEach(() => {
    mockInvoke.mockReset();
    // Default: all data loads return empty
    mockInvoke.mockResolvedValue({
      success: true,
      data: [],
      error: null,
    });
    useAppStore.setState({
      page: "dashboard",
      findings: [],
      activity: [],
      rules: [],
      stats: { critical: 0, high: 0, medium: 0, low: 0, total: 0, unsynced: 0 },
      severityFilter: "all",
      sourceFilter: "all",
      showDismissed: false,
      isScanning: false,
      settings: {
        watchPaths: [],
        autoSync: true,
        apiKey: "",
        scanIntervalSecs: 60,
        blockThreshold: 0.8,
        notifyOnCritical: true,
        notifyOnHigh: true,
      },
      syncStatus: {
        lastSyncAt: null,
        pendingCount: 0,
        isConnected: false,
        isSyncing: false,
      },
    });
  });

  it("renders the layout with sidebar", () => {
    render(<App />);
    expect(screen.getByText("ClawSec Guard")).toBeInTheDocument();
  });

  it("renders Dashboard page by default", () => {
    render(<App />);
    // "Dashboard" appears in both sidebar nav and page heading
    expect(screen.getAllByText("Dashboard").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Security Score")).toBeInTheDocument();
  });

  it("navigates to Findings page", () => {
    render(<App />);
    fireEvent.click(screen.getByText("Findings"));
    // Findings page has filter controls
    expect(screen.getByText("Severity:")).toBeInTheDocument();
  });

  it("navigates to Activity page", () => {
    render(<App />);
    fireEvent.click(screen.getByText("Activity"));
    expect(screen.getByText("Agent Activity")).toBeInTheDocument();
  });

  it("navigates to Settings page", () => {
    render(<App />);
    fireEvent.click(screen.getByText("Settings"));
    expect(screen.getByText("Watch Paths")).toBeInTheDocument();
  });

  it("navigates to Rules page", () => {
    render(<App />);
    fireEvent.click(screen.getByText("Rules"));
    expect(screen.getByText("Security Rules")).toBeInTheDocument();
  });

  it("navigates back to Dashboard", () => {
    render(<App />);
    // Go to Settings
    fireEvent.click(screen.getByText("Settings"));
    expect(screen.getByText("Watch Paths")).toBeInTheDocument();

    // Navigate to Dashboard via sidebar button
    const dashboardButtons = screen.getAllByText("Dashboard");
    fireEvent.click(dashboardButtons[0]!);
    expect(screen.getByText("Security Score")).toBeInTheDocument();
  });
});
