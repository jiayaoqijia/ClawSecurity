import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useBillingStats, useBillingHistory } from "./use-billing";

const mockGetBillingStats = vi.fn();
const mockGetBillingHistory = vi.fn();

vi.mock("@/lib/api", () => ({
  getBillingStats: (...args: unknown[]) => mockGetBillingStats(...args),
  getBillingHistory: (...args: unknown[]) => mockGetBillingHistory(...args),
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  },
}));

describe("useBillingStats", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("starts with loading state", () => {
    mockGetBillingStats.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useBillingStats());
    expect(result.current.isLoading).toBe(true);
    expect(result.current.stats).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("fetches and returns billing stats", async () => {
    const stats = { totalSpent: 1.5, totalLoc: 150, paymentCount: 3, averageRate: 0.01 };
    mockGetBillingStats.mockResolvedValue(stats);

    const { result } = renderHook(() => useBillingStats());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.stats).toEqual(stats);
    expect(result.current.error).toBeNull();
  });

  it("falls back to mock stats on error", async () => {
    mockGetBillingStats.mockRejectedValue(new Error("Network error"));

    const { result } = renderHook(() => useBillingStats());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe("Failed to fetch billing stats");
    expect(result.current.stats).toBeDefined();
    expect(result.current.stats?.averageRate).toBe(0.01);
  });

  it("provides a refetch function", async () => {
    mockGetBillingStats.mockResolvedValue({ totalSpent: 0, totalLoc: 0, paymentCount: 0, averageRate: 0.01 });

    const { result } = renderHook(() => useBillingStats());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(mockGetBillingStats).toHaveBeenCalledTimes(1);
    result.current.refetch();
    await waitFor(() => expect(mockGetBillingStats).toHaveBeenCalledTimes(2));
  });
});

describe("useBillingHistory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("starts with loading state", () => {
    mockGetBillingHistory.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useBillingHistory());
    expect(result.current.isLoading).toBe(true);
    expect(result.current.history).toEqual([]);
  });

  it("fetches billing history", async () => {
    const history = [
      { id: "p1", fixId: "fix-1", amount: 0.08, method: "stripe", status: "completed", createdAt: "2026-02-09T00:00:00Z" },
    ];
    mockGetBillingHistory.mockResolvedValue(history);

    const { result } = renderHook(() => useBillingHistory());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.history).toEqual(history);
    expect(result.current.error).toBeNull();
  });

  it("passes options to the API call", async () => {
    mockGetBillingHistory.mockResolvedValue([]);

    renderHook(() => useBillingHistory({ days: 7, method: "stripe" }));
    await waitFor(() => expect(mockGetBillingHistory).toHaveBeenCalled());

    expect(mockGetBillingHistory).toHaveBeenCalledWith({ days: 7, method: "stripe" });
  });

  it("falls back to filtered mock data on error", async () => {
    mockGetBillingHistory.mockRejectedValue(new Error("fail"));

    const { result } = renderHook(() => useBillingHistory({ method: "crypto" }));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe("Failed to fetch billing history");
    // Mock data has at least one crypto entry
    for (const item of result.current.history) {
      expect(item.method).toBe("crypto");
    }
  });

  it("provides a refetch function", async () => {
    mockGetBillingHistory.mockResolvedValue([]);

    const { result } = renderHook(() => useBillingHistory());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(mockGetBillingHistory).toHaveBeenCalledTimes(1);
    result.current.refetch();
    await waitFor(() => expect(mockGetBillingHistory).toHaveBeenCalledTimes(2));
  });
});
