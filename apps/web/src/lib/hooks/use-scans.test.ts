import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useScans } from "./use-scans";

const mockFetch = vi.fn();

vi.mock("@/lib/api", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  },
  API_BASE: "http://localhost:3001",
}));

describe("useScans", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", mockFetch);
  });

  it("starts with loading state", () => {
    mockFetch.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useScans());
    expect(result.current.isLoading).toBe(true);
    expect(result.current.scans).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it("fetches and returns scans", async () => {
    const scans = [
      { id: "s1", repoUrl: "https://github.com/test/repo", status: "completed", findingsCount: 5, createdAt: "2026-02-09T00:00:00Z" },
    ];
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(scans),
    });

    const { result } = renderHook(() => useScans());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.scans).toEqual(scans);
    expect(result.current.error).toBeNull();
  });

  it("calls the correct API endpoint", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    });

    renderHook(() => useScans());
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());

    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/scan",
      expect.objectContaining({
        headers: { "Content-Type": "application/json" },
      }),
    );
  });

  it("handles API error response", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
      json: () => Promise.resolve({ error: "Server error" }),
    });

    const { result } = renderHook(() => useScans());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe("Server error");
    expect(result.current.scans).toEqual([]);
  });

  it("handles network failure", async () => {
    mockFetch.mockRejectedValue(new TypeError("fetch failed"));

    const { result } = renderHook(() => useScans());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe("Failed to fetch scans");
    expect(result.current.scans).toEqual([]);
  });

  it("provides a refetch function", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    });

    const { result } = renderHook(() => useScans());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(mockFetch).toHaveBeenCalledTimes(1);
    result.current.refetch();
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
  });
});
