import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock web-vitals
const mockOnLCP = vi.fn();
const mockOnFID = vi.fn();
const mockOnCLS = vi.fn();
const mockOnTTFB = vi.fn();
const mockOnINP = vi.fn();

vi.mock("web-vitals", () => ({
  onLCP: mockOnLCP,
  onFID: mockOnFID,
  onCLS: mockOnCLS,
  onTTFB: mockOnTTFB,
  onINP: mockOnINP,
}));

import {
  reportWebVitals,
  configureAnalytics,
  _sendMetricForTesting,
} from "./analytics";

describe("analytics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reportWebVitals registers all five Web Vital observers", async () => {
    await reportWebVitals();
    expect(mockOnLCP).toHaveBeenCalledOnce();
    expect(mockOnFID).toHaveBeenCalledOnce();
    expect(mockOnCLS).toHaveBeenCalledOnce();
    expect(mockOnTTFB).toHaveBeenCalledOnce();
    expect(mockOnINP).toHaveBeenCalledOnce();
  });

  it("sendMetric logs to console in debug mode", () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    configureAnalytics({ debug: true });

    _sendMetricForTesting({
      name: "LCP",
      value: 1200,
      rating: "good",
      id: "v1-123",
      navigationType: "navigate",
      delta: 1200,
      entries: [],
    });

    expect(consoleSpy).toHaveBeenCalledWith("[WebVital] LCP:", 1200);
    consoleSpy.mockRestore();
  });

  it("sendMetric uses sendBeacon when endpoint is configured", () => {
    const mockSendBeacon = vi.fn().mockReturnValue(true);
    Object.defineProperty(globalThis, "navigator", {
      value: { sendBeacon: mockSendBeacon },
      writable: true,
      configurable: true,
    });

    configureAnalytics({ endpoint: "https://analytics.example.com/vitals", debug: false });

    _sendMetricForTesting({
      name: "CLS",
      value: 0.05,
      rating: "good",
      id: "v1-456",
      navigationType: "navigate",
      delta: 0.05,
      entries: [],
    });

    expect(mockSendBeacon).toHaveBeenCalledWith(
      "https://analytics.example.com/vitals",
      expect.any(String),
    );

    const payload = JSON.parse(mockSendBeacon.mock.calls[0][1] as string);
    expect(payload.name).toBe("CLS");
    expect(payload.value).toBe(0.05);
    expect(payload.rating).toBe("good");
  });

  it("sendMetric falls back to fetch when sendBeacon is unavailable", async () => {
    Object.defineProperty(globalThis, "navigator", {
      value: {},
      writable: true,
      configurable: true,
    });
    const mockFetch = vi.fn().mockResolvedValue(new Response());
    vi.stubGlobal("fetch", mockFetch);

    configureAnalytics({ endpoint: "https://analytics.example.com/vitals", debug: false });

    _sendMetricForTesting({
      name: "TTFB",
      value: 300,
      rating: "good",
      id: "v1-789",
      navigationType: "navigate",
      delta: 300,
      entries: [],
    });

    expect(mockFetch).toHaveBeenCalledWith(
      "https://analytics.example.com/vitals",
      expect.objectContaining({
        method: "POST",
        keepalive: true,
      }),
    );

    vi.unstubAllGlobals();
  });

  it("sendMetric does not send to endpoint when endpoint is not configured", () => {
    const mockSendBeacon = vi.fn();
    Object.defineProperty(globalThis, "navigator", {
      value: { sendBeacon: mockSendBeacon },
      writable: true,
      configurable: true,
    });

    configureAnalytics({ debug: false });

    _sendMetricForTesting({
      name: "INP",
      value: 50,
      rating: "good",
      id: "v1-000",
      navigationType: "navigate",
      delta: 50,
      entries: [],
    });

    expect(mockSendBeacon).not.toHaveBeenCalled();
  });

  it("reportWebVitals accepts override config", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    await reportWebVitals({ debug: true });

    // Confirm observers are registered
    expect(mockOnLCP).toHaveBeenCalledOnce();

    // Invoke the callback to confirm debug logging
    const lpcCallback = mockOnLCP.mock.calls[0][0];
    lpcCallback({
      name: "LCP",
      value: 500,
      rating: "good",
      id: "v1-test",
      navigationType: "navigate",
      delta: 500,
      entries: [],
    });

    expect(consoleSpy).toHaveBeenCalledWith("[WebVital] LCP:", 500);
    consoleSpy.mockRestore();
  });

  it("configureAnalytics updates config", () => {
    configureAnalytics({ endpoint: "http://test.local/metrics" });
    // Verify by sending a metric and checking sendBeacon was called
    const mockSendBeacon = vi.fn();
    Object.defineProperty(globalThis, "navigator", {
      value: { sendBeacon: mockSendBeacon },
      writable: true,
      configurable: true,
    });

    _sendMetricForTesting({
      name: "FID",
      value: 10,
      rating: "good",
      id: "v1-cfg",
      navigationType: "navigate",
      delta: 10,
      entries: [],
    });

    expect(mockSendBeacon).toHaveBeenCalledWith(
      "http://test.local/metrics",
      expect.any(String),
    );
  });
});
