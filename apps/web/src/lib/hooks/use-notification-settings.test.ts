import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useNotificationSettings } from "./use-notification-settings";

const mockGetNotificationSettings = vi.fn();
const mockUpdateNotificationSettings = vi.fn();

vi.mock("@/lib/api", () => ({
  getNotificationSettings: (...args: unknown[]) => mockGetNotificationSettings(...args),
  updateNotificationSettings: (...args: unknown[]) => mockUpdateNotificationSettings(...args),
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  },
}));

const sampleSettings = {
  emailOnScanComplete: true,
  emailOnHighSeverity: false,
  slackWebhookUrl: null,
};

describe("useNotificationSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("starts with loading state", () => {
    mockGetNotificationSettings.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useNotificationSettings());
    expect(result.current.loading).toBe(true);
    expect(result.current.settings).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("fetches settings on mount", async () => {
    mockGetNotificationSettings.mockResolvedValue(sampleSettings);

    const { result } = renderHook(() => useNotificationSettings());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.settings).toEqual(sampleSettings);
    expect(result.current.error).toBeNull();
  });

  it("handles fetch error", async () => {
    mockGetNotificationSettings.mockRejectedValue(new Error("fail"));

    const { result } = renderHook(() => useNotificationSettings());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error).toBe("Failed to fetch notification settings");
    expect(result.current.settings).toBeNull();
  });

  it("updates settings", async () => {
    mockGetNotificationSettings.mockResolvedValue(sampleSettings);
    const updated = { ...sampleSettings, emailOnHighSeverity: true };
    mockUpdateNotificationSettings.mockResolvedValue(updated);

    const { result } = renderHook(() => useNotificationSettings());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.updateSettings({ emailOnHighSeverity: true });
    });

    expect(result.current.settings?.emailOnHighSeverity).toBe(true);
    expect(mockUpdateNotificationSettings).toHaveBeenCalledWith({ emailOnHighSeverity: true });
  });

  it("handles update error", async () => {
    mockGetNotificationSettings.mockResolvedValue(sampleSettings);
    mockUpdateNotificationSettings.mockRejectedValue(new Error("fail"));

    const { result } = renderHook(() => useNotificationSettings());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.updateSettings({ emailOnHighSeverity: true });
    });

    expect(result.current.error).toBe("Failed to update notification settings");
    // Original settings should remain
    expect(result.current.settings?.emailOnHighSeverity).toBe(false);
  });

  it("updates slack webhook URL", async () => {
    mockGetNotificationSettings.mockResolvedValue(sampleSettings);
    const updated = { ...sampleSettings, slackWebhookUrl: "https://hooks.slack.com/test" };
    mockUpdateNotificationSettings.mockResolvedValue(updated);

    const { result } = renderHook(() => useNotificationSettings());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.updateSettings({ slackWebhookUrl: "https://hooks.slack.com/test" });
    });

    expect(result.current.settings?.slackWebhookUrl).toBe("https://hooks.slack.com/test");
  });
});
