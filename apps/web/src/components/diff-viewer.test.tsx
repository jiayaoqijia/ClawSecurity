import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { DiffViewer } from "./diff-viewer";

vi.mock("react-diff-viewer-continued", () => ({
  default: ({
    oldValue,
    newValue,
    leftTitle,
    rightTitle,
    splitView,
  }: {
    oldValue: string;
    newValue: string;
    leftTitle?: string;
    rightTitle?: string;
    splitView?: boolean;
  }) => (
    <div data-testid="react-diff-viewer">
      <span data-testid="old-value">{oldValue}</span>
      <span data-testid="new-value">{newValue}</span>
      {leftTitle && <span data-testid="left-title">{leftTitle}</span>}
      {rightTitle && <span data-testid="right-title">{rightTitle}</span>}
      <span data-testid="split-view">{String(splitView)}</span>
    </div>
  ),
  DiffMethod: { WORDS: "words" },
}));

describe("DiffViewer", () => {
  beforeEach(() => {
    cleanup();
  });

  it("renders the file name", () => {
    render(
      <DiffViewer oldCode="old" newCode="new" fileName="src/db.ts" />,
    );
    expect(screen.getByText("src/db.ts")).toBeDefined();
  });

  it("passes old and new code to the diff component", () => {
    render(
      <DiffViewer oldCode="const a = 1;" newCode="const a = 2;" fileName="test.ts" />,
    );
    expect(screen.getByTestId("old-value").textContent).toBe("const a = 1;");
    expect(screen.getByTestId("new-value").textContent).toBe("const a = 2;");
  });

  it("shows before/after titles", () => {
    render(
      <DiffViewer oldCode="old" newCode="new" fileName="test.ts" />,
    );
    expect(screen.getByTestId("left-title").textContent).toBe("Before (vulnerable)");
    expect(screen.getByTestId("right-title").textContent).toBe("After (fixed)");
  });

  it("defaults to split view", () => {
    render(
      <DiffViewer oldCode="old" newCode="new" fileName="test.ts" />,
    );
    expect(screen.getByTestId("split-view").textContent).toBe("true");
  });

  it("supports inline (non-split) view", () => {
    render(
      <DiffViewer oldCode="old" newCode="new" fileName="test.ts" splitView={false} />,
    );
    expect(screen.getByTestId("split-view").textContent).toBe("false");
  });
});
