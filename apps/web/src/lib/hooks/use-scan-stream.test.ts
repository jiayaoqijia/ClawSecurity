import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useScanStream } from "./use-scan-stream";

// Mock the API_BASE import
vi.mock("@/lib/api", () => ({
  API_BASE: "http://localhost:3001",
}));

// Capture WebSocket instances
let mockWsInstances: MockWebSocket[];

class MockWebSocket {
  url: string;
  listeners: Record<string, Array<(e: unknown) => void>> = {};
  closed = false;

  constructor(url: string) {
    this.url = url;
    mockWsInstances.push(this);
  }

  addEventListener(event: string, handler: (e: unknown) => void) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(handler);
  }

  close() {
    this.closed = true;
  }

  // Helpers to simulate events
  simulateOpen() {
    for (const h of this.listeners["open"] ?? []) h({});
  }

  simulateMessage(data: string) {
    for (const h of this.listeners["message"] ?? []) h({ data });
  }

  simulateClose() {
    for (const h of this.listeners["close"] ?? []) h({});
  }

  simulateError() {
    for (const h of this.listeners["error"] ?? []) h({});
  }
}

describe("useScanStream", () => {
  beforeEach(() => {
    mockWsInstances = [];
    vi.useFakeTimers();
    vi.stubGlobal("WebSocket", MockWebSocket);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("starts disconnected when scanId is null", () => {
    const { result } = renderHook(() => useScanStream(null));
    expect(result.current.status).toBe("disconnected");
    expect(result.current.isConnected).toBe(false);
    expect(result.current.events).toEqual([]);
    expect(mockWsInstances).toHaveLength(0);
  });

  it("connects to WebSocket when scanId is provided", () => {
    const { result } = renderHook(() => useScanStream("scan-123"));
    expect(mockWsInstances).toHaveLength(1);
    expect(mockWsInstances[0].url).toBe(
      "ws://localhost:3001/api/v1/stream/scan-123",
    );
    expect(result.current.status).toBe("connecting");
  });

  it("transitions to connected on WebSocket open", () => {
    const { result } = renderHook(() => useScanStream("scan-123"));
    act(() => {
      mockWsInstances[0].simulateOpen();
    });
    expect(result.current.status).toBe("connected");
    expect(result.current.isConnected).toBe(true);
  });

  it("accumulates events from messages", () => {
    const { result } = renderHook(() => useScanStream("scan-123"));
    act(() => {
      mockWsInstances[0].simulateOpen();
    });
    act(() => {
      mockWsInstances[0].simulateMessage(
        JSON.stringify({ type: "progress", scanId: "scan-123", data: { percent: 50 } }),
      );
    });
    expect(result.current.events).toHaveLength(1);
    expect(result.current.events[0].type).toBe("progress");

    act(() => {
      mockWsInstances[0].simulateMessage(
        JSON.stringify({ type: "complete", scanId: "scan-123", data: {} }),
      );
    });
    expect(result.current.events).toHaveLength(2);
  });

  it("ignores malformed JSON messages", () => {
    const { result } = renderHook(() => useScanStream("scan-123"));
    act(() => {
      mockWsInstances[0].simulateOpen();
    });
    act(() => {
      mockWsInstances[0].simulateMessage("not-json");
    });
    expect(result.current.events).toHaveLength(0);
  });

  it("transitions to disconnected on close", () => {
    const { result } = renderHook(() => useScanStream("scan-123"));
    act(() => {
      mockWsInstances[0].simulateOpen();
    });
    act(() => {
      mockWsInstances[0].simulateClose();
    });
    expect(result.current.status).toBe("disconnected");
    expect(result.current.isConnected).toBe(false);
  });

  it("reconnects with exponential backoff on close", () => {
    renderHook(() => useScanStream("scan-123"));
    expect(mockWsInstances).toHaveLength(1);

    act(() => {
      mockWsInstances[0].simulateOpen();
    });

    // First close triggers reconnect after 1000ms
    act(() => {
      mockWsInstances[0].simulateClose();
    });
    expect(mockWsInstances).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(mockWsInstances).toHaveLength(2);

    // Second close triggers reconnect after 2000ms
    act(() => {
      mockWsInstances[1].simulateClose();
    });
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(mockWsInstances).toHaveLength(2);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(mockWsInstances).toHaveLength(3);
  });

  it("stops reconnecting after MAX_RETRIES", () => {
    renderHook(() => useScanStream("scan-123"));

    // Simulate 6 close events (MAX_RETRIES = 6)
    for (let i = 0; i < 6; i++) {
      act(() => {
        mockWsInstances[mockWsInstances.length - 1].simulateClose();
      });
      act(() => {
        vi.advanceTimersByTime(1000 * 2 ** i);
      });
    }

    const countAfterMaxRetries = mockWsInstances.length;
    // One more close should NOT trigger another reconnect
    act(() => {
      mockWsInstances[mockWsInstances.length - 1].simulateClose();
    });
    act(() => {
      vi.advanceTimersByTime(100_000);
    });
    expect(mockWsInstances).toHaveLength(countAfterMaxRetries);
  });

  it("cleans up WebSocket on unmount", () => {
    const { unmount } = renderHook(() => useScanStream("scan-123"));
    const ws = mockWsInstances[0];
    expect(ws.closed).toBe(false);
    unmount();
    expect(ws.closed).toBe(true);
  });

  it("cleans up when scanId changes to null", () => {
    const { rerender } = renderHook(
      ({ id }: { id: string | null }) => useScanStream(id),
      { initialProps: { id: "scan-123" } },
    );
    expect(mockWsInstances).toHaveLength(1);
    const ws = mockWsInstances[0];

    rerender({ id: null });
    expect(ws.closed).toBe(true);
  });
});
