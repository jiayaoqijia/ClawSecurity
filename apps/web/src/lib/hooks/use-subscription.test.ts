import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useSubscription } from "./use-subscription";

const mockGetSubscription = vi.fn();

vi.mock("@/lib/api", () => ({
  getSubscription: (...args: unknown[]) => mockGetSubscription(...args),
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  },
}));

const mockSubResponse = (tier: string, fixesUsed = 0, fixesRemaining = 5) => ({
  subscription: {
    id: "sub_1",
    userId: "user_1",
    tier,
    status: "active",
    paymentMethod: "stripe",
    stripeSubscriptionId: "sub_stripe_1",
    stripeCustomerId: "cus_1",
    cryptoWalletAddress: null,
    currentPeriodStart: "2026-02-01T00:00:00Z",
    currentPeriodEnd: "2026-03-01T00:00:00Z",
    cancelAtPeriodEnd: false,
    fixesUsedThisMonth: fixesUsed,
    usageResetAt: "2026-03-01T00:00:00Z",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-02-01T00:00:00Z",
  },
  usage: {
    fixesUsedThisMonth: fixesUsed,
    fixesRemaining,
    scansThisMonth: 10,
    periodEnd: "2026-03-01T00:00:00Z",
  },
});

describe("useSubscription", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("starts with loading state", () => {
    mockGetSubscription.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useSubscription());
    expect(result.current.isLoading).toBe(true);
    expect(result.current.subscription).toBeNull();
    expect(result.current.usage).toBeNull();
  });

  it("fetches and returns subscription data", async () => {
    const data = mockSubResponse("pro", 2, 3);
    mockGetSubscription.mockResolvedValue(data);

    const { result } = renderHook(() => useSubscription());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.subscription).toEqual(data.subscription);
    expect(result.current.usage).toEqual(data.usage);
    expect(result.current.error).toBeNull();
  });

  it("returns isFreeTier true for free subscriptions", async () => {
    mockGetSubscription.mockResolvedValue(mockSubResponse("free", 0, 0));

    const { result } = renderHook(() => useSubscription());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.isFreeTier).toBe(true);
    expect(result.current.canAccessFixes).toBe(false);
  });

  it("returns isFreeTier false for pro subscriptions", async () => {
    mockGetSubscription.mockResolvedValue(mockSubResponse("pro", 1, 4));

    const { result } = renderHook(() => useSubscription());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.isFreeTier).toBe(false);
    expect(result.current.canAccessFixes).toBe(true);
  });

  it("returns canAccessFixes false when pro limit reached", async () => {
    mockGetSubscription.mockResolvedValue(mockSubResponse("pro", 5, 0));

    const { result } = renderHook(() => useSubscription());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.canAccessFixes).toBe(false);
  });

  it("returns canAccessFixes true for enterprise", async () => {
    mockGetSubscription.mockResolvedValue(
      mockSubResponse("enterprise", 100, -1),
    );

    const { result } = renderHook(() => useSubscription());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.isFreeTier).toBe(false);
    expect(result.current.canAccessFixes).toBe(true);
  });

  it("falls back to mock data on error", async () => {
    mockGetSubscription.mockRejectedValue(new Error("Network error"));

    const { result } = renderHook(() => useSubscription());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe("Failed to fetch subscription");
    expect(result.current.subscription).toBeDefined();
    expect(result.current.subscription?.tier).toBe("free");
  });

  it("provides a refetch function", async () => {
    mockGetSubscription.mockResolvedValue(mockSubResponse("pro"));

    const { result } = renderHook(() => useSubscription());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(mockGetSubscription).toHaveBeenCalledTimes(1);
    result.current.refetch();
    await waitFor(() =>
      expect(mockGetSubscription).toHaveBeenCalledTimes(2),
    );
  });
});
