import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Layout } from "./Layout";
import { useAppStore } from "@/lib/store";

describe("Layout", () => {
  beforeEach(() => {
    useAppStore.setState({
      page: "dashboard",
      stats: { critical: 0, high: 0, medium: 0, low: 0, total: 0, unsynced: 0 },
      syncStatus: {
        lastSyncAt: null,
        pendingCount: 0,
        isConnected: false,
        isSyncing: false,
      },
    });
  });

  it("renders the ClawSec Guard title", () => {
    render(<Layout><div>Content</div></Layout>);
    expect(screen.getByText("ClawSec Guard")).toBeInTheDocument();
  });

  it("renders all nav items", () => {
    render(<Layout><div>Content</div></Layout>);
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.getByText("Findings")).toBeInTheDocument();
    expect(screen.getByText("Activity")).toBeInTheDocument();
    expect(screen.getByText("Rules")).toBeInTheDocument();
    expect(screen.getByText("Settings")).toBeInTheDocument();
  });

  it("renders children in main content area", () => {
    render(<Layout><div>Test Content</div></Layout>);
    expect(screen.getByText("Test Content")).toBeInTheDocument();
  });

  it("highlights active page (dashboard by default)", () => {
    render(<Layout><div>Content</div></Layout>);
    const dashboardBtn = screen.getByText("Dashboard").closest("button")!;
    expect(dashboardBtn.className).toContain("bg-zinc-800");
  });

  it("changes page when nav item clicked", () => {
    render(<Layout><div>Content</div></Layout>);
    fireEvent.click(screen.getByText("Findings"));
    expect(useAppStore.getState().page).toBe("findings");
  });

  it("shows findings count badge when total > 0", () => {
    useAppStore.setState({
      stats: { critical: 1, high: 2, medium: 0, low: 0, total: 3, unsynced: 0 },
    });
    render(<Layout><div>Content</div></Layout>);
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("does not show findings count badge when total is 0", () => {
    render(<Layout><div>Content</div></Layout>);
    const findingsBtn = screen.getByText("Findings").closest("button")!;
    // No count badge span inside button
    const countBadge = findingsBtn.querySelector(".bg-red-600\\/20");
    expect(countBadge).toBeNull();
  });

  it("shows Offline when not connected", () => {
    render(<Layout><div>Content</div></Layout>);
    expect(screen.getByText("Offline")).toBeInTheDocument();
  });

  it("shows Connected when connected", () => {
    useAppStore.setState({
      syncStatus: {
        lastSyncAt: null,
        pendingCount: 0,
        isConnected: true,
        isSyncing: false,
      },
    });
    render(<Layout><div>Content</div></Layout>);
    expect(screen.getByText("Connected")).toBeInTheDocument();
  });

  it("shows pending count when > 0", () => {
    useAppStore.setState({
      syncStatus: {
        lastSyncAt: null,
        pendingCount: 5,
        isConnected: true,
        isSyncing: false,
      },
    });
    render(<Layout><div>Content</div></Layout>);
    expect(screen.getByText("5 pending")).toBeInTheDocument();
  });
});
