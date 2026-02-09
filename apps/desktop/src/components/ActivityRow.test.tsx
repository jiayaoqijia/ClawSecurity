import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ActivityRow } from "./ActivityRow";
import type { ActivityLogEntry } from "@/lib/api";

function makeEntry(overrides: Partial<ActivityLogEntry> = {}): ActivityLogEntry {
  return {
    id: 1,
    timestamp: "2025-01-15T10:30:00Z",
    agent_name: "claude-agent",
    pid: 12345,
    action: "exec",
    target: "/usr/bin/curl",
    risk_score: 0.6,
    blocked: false,
    ...overrides,
  };
}

function renderRow(entry: ActivityLogEntry) {
  return render(
    <table>
      <tbody>
        <ActivityRow entry={entry} />
      </tbody>
    </table>,
  );
}

describe("ActivityRow", () => {
  it("renders timestamp", () => {
    renderRow(makeEntry());
    expect(screen.getByText("2025-01-15T10:30:00Z")).toBeInTheDocument();
  });

  it("renders agent name", () => {
    renderRow(makeEntry());
    expect(screen.getByText("claude-agent")).toBeInTheDocument();
  });

  it("renders 'unknown' when agent_name is null", () => {
    renderRow(makeEntry({ agent_name: null }));
    expect(screen.getByText("unknown")).toBeInTheDocument();
  });

  it("renders PID", () => {
    renderRow(makeEntry());
    expect(screen.getByText("12345")).toBeInTheDocument();
  });

  it("renders action with icon", () => {
    renderRow(makeEntry({ action: "exec" }));
    expect(screen.getByText("exec")).toBeInTheDocument();
  });

  it("renders target path", () => {
    renderRow(makeEntry());
    expect(screen.getByText("/usr/bin/curl")).toBeInTheDocument();
  });

  it("renders risk score with 2 decimal places", () => {
    renderRow(makeEntry({ risk_score: 0.6 }));
    expect(screen.getByText("0.60")).toBeInTheDocument();
  });

  it("renders dash when risk_score is null", () => {
    renderRow(makeEntry({ risk_score: null }));
    // The risk cell should display "-"
    const cells = screen.getAllByRole("cell");
    const riskCell = cells[5]!;
    expect(riskCell.textContent).toBe("-");
  });

  it("applies red color for high risk score (>=0.8)", () => {
    renderRow(makeEntry({ risk_score: 0.9 }));
    const riskElement = screen.getByText("0.90");
    expect(riskElement.closest("td")!.className).toContain("text-red-400");
  });

  it("applies orange color for medium risk score (>=0.5)", () => {
    renderRow(makeEntry({ risk_score: 0.6 }));
    const riskElement = screen.getByText("0.60");
    expect(riskElement.closest("td")!.className).toContain("text-orange-400");
  });

  it("applies green color for low risk score (<0.3)", () => {
    renderRow(makeEntry({ risk_score: 0.1 }));
    const riskElement = screen.getByText("0.10");
    expect(riskElement.closest("td")!.className).toContain("text-green-400");
  });

  it("shows BLOCKED badge when blocked is true", () => {
    renderRow(makeEntry({ blocked: true }));
    expect(screen.getByText("BLOCKED")).toBeInTheDocument();
  });

  it("does not show BLOCKED badge when blocked is false", () => {
    renderRow(makeEntry({ blocked: false }));
    expect(screen.queryByText("BLOCKED")).not.toBeInTheDocument();
  });
});
