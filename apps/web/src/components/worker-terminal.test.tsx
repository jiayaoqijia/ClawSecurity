import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { WorkerTerminal } from "./worker-terminal";

vi.mock("next/dynamic", () => ({
  default: (loader: () => Promise<unknown>) => {
    let Component: React.ComponentType<Record<string, unknown>> | null = null;
    loader().then((mod) => {
      Component = mod as React.ComponentType<Record<string, unknown>>;
    });
    return function DynamicComponent(props: Record<string, unknown>) {
      return (
        <div data-testid="worker-terminal" data-props={JSON.stringify(props)}>
          Worker Terminal
        </div>
      );
    };
  },
}));

describe("WorkerTerminal", () => {
  beforeEach(() => {
    cleanup();
  });

  it("renders the terminal container", () => {
    render(<WorkerTerminal />);
    expect(screen.getByTestId("worker-terminal")).toBeDefined();
  });

  it("passes lines prop through", () => {
    const lines = ["Line 1", "Line 2"];
    render(<WorkerTerminal lines={lines} />);
    const el = screen.getByTestId("worker-terminal");
    const props = JSON.parse(el.getAttribute("data-props") ?? "{}");
    expect(props.lines).toEqual(lines);
  });

  it("passes websocketUrl prop through", () => {
    render(<WorkerTerminal websocketUrl="ws://localhost:3001/stream" />);
    const el = screen.getByTestId("worker-terminal");
    const props = JSON.parse(el.getAttribute("data-props") ?? "{}");
    expect(props.websocketUrl).toBe("ws://localhost:3001/stream");
  });

  it("passes className prop through", () => {
    render(<WorkerTerminal className="custom-terminal" />);
    const el = screen.getByTestId("worker-terminal");
    const props = JSON.parse(el.getAttribute("data-props") ?? "{}");
    expect(props.className).toBe("custom-terminal");
  });
});
