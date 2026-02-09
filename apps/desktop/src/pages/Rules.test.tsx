import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Rules } from "./Rules";
import { useAppStore } from "@/lib/store";
import type { RuleVersion } from "@/lib/api";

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

function makeRule(overrides: Partial<RuleVersion> = {}): RuleVersion {
  return {
    rule_id: "xss-dom-001",
    version: "1.2.0",
    content: "rule content...",
    updated_at: "2025-01-15T00:00:00Z",
    ...overrides,
  };
}

describe("Rules", () => {
  beforeEach(() => {
    mockInvoke.mockReset();
    useAppStore.setState({
      rules: [],
    });
  });

  it("renders the Security Rules heading", () => {
    render(<Rules />);
    expect(screen.getByText("Security Rules")).toBeInTheDocument();
  });

  it("renders Check for Updates button", () => {
    render(<Rules />);
    expect(screen.getByText("Check for Updates")).toBeInTheDocument();
  });

  it("shows empty state when no rules installed", () => {
    render(<Rules />);
    expect(
      screen.getByText('No rules installed. Click "Check for Updates" to download rules.'),
    ).toBeInTheDocument();
  });

  it("renders rules table when rules exist", () => {
    useAppStore.setState({
      rules: [makeRule()],
    });
    render(<Rules />);
    expect(screen.getByText("Rule ID")).toBeInTheDocument();
    expect(screen.getByText("Version")).toBeInTheDocument();
    expect(screen.getByText("Updated At")).toBeInTheDocument();
  });

  it("renders rule data in table", () => {
    useAppStore.setState({
      rules: [
        makeRule({ rule_id: "xss-dom-001", version: "1.2.0", updated_at: "2025-01-15T00:00:00Z" }),
        makeRule({ rule_id: "sqli-param-002", version: "2.0.0", updated_at: null }),
      ],
    });
    render(<Rules />);
    expect(screen.getByText("xss-dom-001")).toBeInTheDocument();
    expect(screen.getByText("1.2.0")).toBeInTheDocument();
    expect(screen.getByText("2025-01-15T00:00:00Z")).toBeInTheDocument();
    expect(screen.getByText("sqli-param-002")).toBeInTheDocument();
    expect(screen.getByText("2.0.0")).toBeInTheDocument();
    // null updated_at shows "-"
    expect(screen.getByText("-")).toBeInTheDocument();
  });

  it("shows category summary counts", () => {
    useAppStore.setState({
      rules: [
        makeRule({ rule_id: "xss-dom-001" }),
        makeRule({ rule_id: "xss-ref-002" }),
        makeRule({ rule_id: "sqli-param-001" }),
      ],
    });
    render(<Rules />);
    // "xss" category has 2, "sqli" has 1, total is 3
    expect(screen.getByText("xss")).toBeInTheDocument();
    expect(screen.getByText("sqli")).toBeInTheDocument();
    expect(screen.getByText("Total")).toBeInTheDocument();
  });

  it("shows Checking... while updating", async () => {
    // Make invoke hang so we can see the loading state
    mockInvoke.mockReturnValue(new Promise(() => {}));
    render(<Rules />);

    fireEvent.click(screen.getByText("Check for Updates"));
    expect(screen.getByText("Checking...")).toBeInTheDocument();
  });

  it("shows update result after successful check", async () => {
    mockInvoke.mockResolvedValue({
      success: true,
      data: 3,
      error: null,
    });

    render(<Rules />);
    fireEvent.click(screen.getByText("Check for Updates"));

    await waitFor(() => {
      expect(screen.getByText("Updated 3 rule(s)")).toBeInTheDocument();
    });
  });

  it("shows 'All rules are up to date' when 0 updates", async () => {
    mockInvoke.mockResolvedValue({
      success: true,
      data: 0,
      error: null,
    });

    render(<Rules />);
    fireEvent.click(screen.getByText("Check for Updates"));

    await waitFor(() => {
      expect(screen.getByText("All rules are up to date")).toBeInTheDocument();
    });
  });

  it("shows error message on update failure", async () => {
    mockInvoke.mockResolvedValue({
      success: false,
      data: null,
      error: "Network error",
    });

    render(<Rules />);
    fireEvent.click(screen.getByText("Check for Updates"));

    await waitFor(() => {
      expect(screen.getByText("Update failed: Network error")).toBeInTheDocument();
    });
  });
});
