import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { FindingCard } from "./FindingCard";
import type { LocalFinding } from "@/lib/api";

function makeFinding(overrides: Partial<LocalFinding> = {}): LocalFinding {
  return {
    id: "f-1",
    scan_id: null,
    source: "watcher",
    engine: "semgrep",
    rule_id: "xss-dom",
    severity: "high",
    file_path: "src/app.ts",
    line_number: 42,
    title: "DOM XSS vulnerability",
    description: null,
    synced_at: null,
    dismissed: false,
    ...overrides,
  };
}

describe("FindingCard", () => {
  it("renders finding title", () => {
    render(<FindingCard finding={makeFinding()} />);
    expect(screen.getByText("DOM XSS vulnerability")).toBeInTheDocument();
  });

  it("renders severity badge", () => {
    render(<FindingCard finding={makeFinding({ severity: "critical" })} />);
    expect(screen.getByText("CRITICAL")).toBeInTheDocument();
  });

  it("renders engine and rule_id", () => {
    render(<FindingCard finding={makeFinding()} />);
    expect(screen.getByText("semgrep")).toBeInTheDocument();
    expect(screen.getByText("xss-dom")).toBeInTheDocument();
  });

  it("renders file path with line number", () => {
    render(<FindingCard finding={makeFinding()} />);
    expect(screen.getByText("src/app.ts:42")).toBeInTheDocument();
  });

  it("renders file path without line number when null", () => {
    render(<FindingCard finding={makeFinding({ line_number: null })} />);
    expect(screen.getByText("src/app.ts")).toBeInTheDocument();
  });

  it("renders description when present", () => {
    render(
      <FindingCard
        finding={makeFinding({ description: "User input flows to innerHTML" })}
      />,
    );
    expect(
      screen.getByText("User input flows to innerHTML"),
    ).toBeInTheDocument();
  });

  it("does not render description when null", () => {
    const { container } = render(
      <FindingCard finding={makeFinding({ description: null })} />,
    );
    // The description paragraph should not exist
    expect(container.querySelector("p")).toBeNull();
  });

  it("renders source badge", () => {
    render(<FindingCard finding={makeFinding({ source: "process" })} />);
    expect(screen.getByText("process")).toBeInTheDocument();
  });

  it("shows 'pending sync' when synced_at is null", () => {
    render(<FindingCard finding={makeFinding({ synced_at: null })} />);
    expect(screen.getByText("pending sync")).toBeInTheDocument();
  });

  it("shows 'synced' when synced_at has value", () => {
    render(
      <FindingCard finding={makeFinding({ synced_at: "2025-01-01T00:00:00Z" })} />,
    );
    expect(screen.getByText("synced")).toBeInTheDocument();
  });

  it("shows Dismiss button when onDismiss provided and not dismissed", () => {
    const onDismiss = vi.fn();
    render(<FindingCard finding={makeFinding()} onDismiss={onDismiss} />);
    expect(screen.getByText("Dismiss")).toBeInTheDocument();
  });

  it("calls onDismiss with finding id when Dismiss clicked", () => {
    const onDismiss = vi.fn();
    render(<FindingCard finding={makeFinding()} onDismiss={onDismiss} />);
    fireEvent.click(screen.getByText("Dismiss"));
    expect(onDismiss).toHaveBeenCalledWith("f-1");
  });

  it("hides Dismiss button when finding is dismissed", () => {
    const onDismiss = vi.fn();
    render(
      <FindingCard
        finding={makeFinding({ dismissed: true })}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.queryByText("Dismiss")).not.toBeInTheDocument();
  });

  it("hides Dismiss button when onDismiss not provided", () => {
    render(<FindingCard finding={makeFinding()} />);
    expect(screen.queryByText("Dismiss")).not.toBeInTheDocument();
  });
});
