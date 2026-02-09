import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Settings } from "./Settings";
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

describe("Settings", () => {
  beforeEach(() => {
    mockInvoke.mockReset();
    mockInvoke.mockResolvedValue({ success: true, data: "ok", error: null });
    useAppStore.setState({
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

  it("renders the Settings heading", () => {
    render(<Settings />);
    expect(screen.getByText("Settings")).toBeInTheDocument();
  });

  it("renders Watch Paths section", () => {
    render(<Settings />);
    expect(screen.getByText("Watch Paths")).toBeInTheDocument();
  });

  it("renders existing watch paths", () => {
    useAppStore.setState({
      settings: {
        ...useAppStore.getState().settings,
        watchPaths: ["/home/user/project", "/tmp/test"],
      },
    });
    render(<Settings />);
    expect(screen.getByText("/home/user/project")).toBeInTheDocument();
    expect(screen.getByText("/tmp/test")).toBeInTheDocument();
  });

  it("adds a new watch path", () => {
    render(<Settings />);
    const input = screen.getByPlaceholderText("/path/to/project");
    fireEvent.change(input, { target: { value: "/new/path" } });
    fireEvent.click(screen.getByText("Add"));

    expect(useAppStore.getState().settings.watchPaths).toContain("/new/path");
  });

  it("adds path on Enter key press", () => {
    render(<Settings />);
    const input = screen.getByPlaceholderText("/path/to/project");
    fireEvent.change(input, { target: { value: "/enter/path" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(useAppStore.getState().settings.watchPaths).toContain("/enter/path");
  });

  it("does not add empty path", () => {
    render(<Settings />);
    fireEvent.click(screen.getByText("Add"));
    expect(useAppStore.getState().settings.watchPaths).toHaveLength(0);
  });

  it("removes a watch path", () => {
    useAppStore.setState({
      settings: {
        ...useAppStore.getState().settings,
        watchPaths: ["/path/one", "/path/two"],
      },
    });
    render(<Settings />);
    const removeButtons = screen.getAllByText("Remove");
    fireEvent.click(removeButtons[0]!);

    expect(useAppStore.getState().settings.watchPaths).toEqual(["/path/two"]);
  });

  it("renders Start Watching and Stop buttons", () => {
    render(<Settings />);
    expect(screen.getByText("Start Watching")).toBeInTheDocument();
    expect(screen.getByText("Stop")).toBeInTheDocument();
  });

  it("renders Cloud Sync section", () => {
    render(<Settings />);
    expect(screen.getByText("Cloud Sync")).toBeInTheDocument();
  });

  it("renders auto-sync checkbox", () => {
    render(<Settings />);
    expect(screen.getByText("Auto-sync findings")).toBeInTheDocument();
  });

  it("toggles autoSync setting", () => {
    render(<Settings />);
    const checkboxes = screen.getAllByRole("checkbox");
    // Auto-sync is the first checkbox
    const autoSyncCheckbox = checkboxes[0]!;
    fireEvent.click(autoSyncCheckbox);
    expect(useAppStore.getState().settings.autoSync).toBe(false);
  });

  it("renders API Key input", () => {
    render(<Settings />);
    expect(screen.getByText("API Key")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("clawsec_...")).toBeInTheDocument();
  });

  it("updates API key", () => {
    render(<Settings />);
    const apiKeyInput = screen.getByPlaceholderText("clawsec_...");
    fireEvent.change(apiKeyInput, { target: { value: "clawsec_test123" } });
    expect(useAppStore.getState().settings.apiKey).toBe("clawsec_test123");
  });

  it("renders Sync Now button", () => {
    render(<Settings />);
    expect(screen.getByText("Sync Now")).toBeInTheDocument();
  });

  it("shows Syncing... when syncing", () => {
    useAppStore.setState({
      syncStatus: {
        lastSyncAt: null,
        pendingCount: 0,
        isConnected: false,
        isSyncing: true,
      },
    });
    render(<Settings />);
    expect(screen.getByText("Syncing...")).toBeInTheDocument();
  });

  it("renders Monitoring section with scan interval", () => {
    render(<Settings />);
    expect(screen.getByText("Monitoring")).toBeInTheDocument();
    expect(screen.getByText("Scan interval (seconds)")).toBeInTheDocument();
  });

  it("renders block threshold input", () => {
    render(<Settings />);
    expect(screen.getByText("Block threshold (0.0 - 1.0)")).toBeInTheDocument();
  });

  it("renders Notifications section", () => {
    render(<Settings />);
    expect(screen.getByText("Notifications")).toBeInTheDocument();
    expect(screen.getByText("Notify on critical findings")).toBeInTheDocument();
    expect(screen.getByText("Notify on high severity findings")).toBeInTheDocument();
  });
});
