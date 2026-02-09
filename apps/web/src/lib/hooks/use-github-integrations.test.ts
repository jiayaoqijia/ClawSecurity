import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useGithubIntegrations } from "./use-github-integrations";

const mockGetIntegrations = vi.fn();
const mockAddIntegration = vi.fn();
const mockRemoveIntegration = vi.fn();

vi.mock("@/lib/api", () => ({
  getGithubIntegrations: (...args: unknown[]) => mockGetIntegrations(...args),
  addGithubIntegration: (...args: unknown[]) => mockAddIntegration(...args),
  removeGithubIntegration: (...args: unknown[]) => mockRemoveIntegration(...args),
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  },
}));

describe("useGithubIntegrations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("starts with loading state", () => {
    mockGetIntegrations.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useGithubIntegrations());
    expect(result.current.loading).toBe(true);
    expect(result.current.integrations).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it("fetches integrations on mount", async () => {
    const integrations = [
      { id: "i1", repoUrl: "https://github.com/test/repo", enabled: true, createdAt: "2026-02-09T00:00:00Z" },
    ];
    mockGetIntegrations.mockResolvedValue(integrations);

    const { result } = renderHook(() => useGithubIntegrations());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.integrations).toEqual(integrations);
    expect(result.current.error).toBeNull();
  });

  it("handles fetch error", async () => {
    mockGetIntegrations.mockRejectedValue(new Error("fail"));

    const { result } = renderHook(() => useGithubIntegrations());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error).toBe("Failed to fetch GitHub integrations");
    expect(result.current.integrations).toEqual([]);
  });

  it("adds an integration", async () => {
    mockGetIntegrations.mockResolvedValue([]);
    const newIntegration = { id: "i2", repoUrl: "https://github.com/new/repo", enabled: true, createdAt: "2026-02-09T00:00:00Z" };
    mockAddIntegration.mockResolvedValue(newIntegration);

    const { result } = renderHook(() => useGithubIntegrations());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.addIntegration("https://github.com/new/repo");
    });

    expect(result.current.integrations).toContainEqual(newIntegration);
    expect(mockAddIntegration).toHaveBeenCalledWith("https://github.com/new/repo");
  });

  it("handles add integration error", async () => {
    mockGetIntegrations.mockResolvedValue([]);
    mockAddIntegration.mockRejectedValue(new Error("fail"));

    const { result } = renderHook(() => useGithubIntegrations());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.addIntegration("https://github.com/bad/repo");
    });

    expect(result.current.error).toBe("Failed to add GitHub integration");
  });

  it("removes an integration", async () => {
    const integrations = [
      { id: "i1", repoUrl: "https://github.com/test/repo", enabled: true, createdAt: "2026-02-09T00:00:00Z" },
      { id: "i2", repoUrl: "https://github.com/other/repo", enabled: true, createdAt: "2026-02-08T00:00:00Z" },
    ];
    mockGetIntegrations.mockResolvedValue(integrations);
    mockRemoveIntegration.mockResolvedValue(undefined);

    const { result } = renderHook(() => useGithubIntegrations());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.removeIntegration("i1");
    });

    expect(result.current.integrations).toHaveLength(1);
    expect(result.current.integrations[0].id).toBe("i2");
  });

  it("handles remove integration error", async () => {
    mockGetIntegrations.mockResolvedValue([
      { id: "i1", repoUrl: "https://github.com/test/repo", enabled: true, createdAt: "2026-02-09T00:00:00Z" },
    ]);
    mockRemoveIntegration.mockRejectedValue(new Error("fail"));

    const { result } = renderHook(() => useGithubIntegrations());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.removeIntegration("i1");
    });

    expect(result.current.error).toBe("Failed to remove GitHub integration");
    // Integration should still be present since removal failed
    expect(result.current.integrations).toHaveLength(1);
  });
});
