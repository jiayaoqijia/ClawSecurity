import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useSchedules } from "./use-schedules";

const mockListSchedules = vi.fn();
const mockCreateSchedule = vi.fn();
const mockUpdateSchedule = vi.fn();
const mockDeleteSchedule = vi.fn();

vi.mock("@/lib/api", () => ({
  listSchedules: (...args: unknown[]) => mockListSchedules(...args),
  createSchedule: (...args: unknown[]) => mockCreateSchedule(...args),
  updateSchedule: (...args: unknown[]) => mockUpdateSchedule(...args),
  deleteSchedule: (...args: unknown[]) => mockDeleteSchedule(...args),
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  },
}));

const sampleSchedule = {
  id: "sch-1",
  repoUrl: "https://github.com/test/repo",
  cronExpression: "0 0 * * *",
  engines: ["semgrep"],
  enabled: true,
  lastRunAt: null,
  nextRunAt: "2026-02-10T00:00:00Z",
  createdAt: "2026-02-09T00:00:00Z",
};

describe("useSchedules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("starts with loading state", () => {
    mockListSchedules.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useSchedules());
    expect(result.current.loading).toBe(true);
    expect(result.current.schedules).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it("fetches schedules on mount", async () => {
    mockListSchedules.mockResolvedValue([sampleSchedule]);

    const { result } = renderHook(() => useSchedules());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.schedules).toEqual([sampleSchedule]);
    expect(result.current.error).toBeNull();
  });

  it("handles fetch error", async () => {
    mockListSchedules.mockRejectedValue(new Error("fail"));

    const { result } = renderHook(() => useSchedules());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error).toBe("Failed to fetch schedules");
    expect(result.current.schedules).toEqual([]);
  });

  it("creates a schedule", async () => {
    mockListSchedules.mockResolvedValue([]);
    const newSchedule = { ...sampleSchedule, id: "sch-2" };
    mockCreateSchedule.mockResolvedValue(newSchedule);

    const { result } = renderHook(() => useSchedules());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.createSchedule({
        repoUrl: "https://github.com/test/repo",
        cronExpression: "0 0 * * *",
        engines: ["semgrep"],
      });
    });

    expect(result.current.schedules).toContainEqual(newSchedule);
  });

  it("handles create schedule error", async () => {
    mockListSchedules.mockResolvedValue([]);
    mockCreateSchedule.mockRejectedValue(new Error("fail"));

    const { result } = renderHook(() => useSchedules());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.createSchedule({
        repoUrl: "https://github.com/test/repo",
        cronExpression: "0 0 * * *",
      });
    });

    expect(result.current.error).toBe("Failed to create schedule");
  });

  it("updates a schedule", async () => {
    mockListSchedules.mockResolvedValue([sampleSchedule]);
    const updated = { ...sampleSchedule, enabled: false };
    mockUpdateSchedule.mockResolvedValue(updated);

    const { result } = renderHook(() => useSchedules());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.updateSchedule("sch-1", { enabled: false });
    });

    expect(result.current.schedules[0].enabled).toBe(false);
  });

  it("handles update schedule error", async () => {
    mockListSchedules.mockResolvedValue([sampleSchedule]);
    mockUpdateSchedule.mockRejectedValue(new Error("fail"));

    const { result } = renderHook(() => useSchedules());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.updateSchedule("sch-1", { enabled: false });
    });

    expect(result.current.error).toBe("Failed to update schedule");
  });

  it("deletes a schedule", async () => {
    mockListSchedules.mockResolvedValue([sampleSchedule]);
    mockDeleteSchedule.mockResolvedValue(undefined);

    const { result } = renderHook(() => useSchedules());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.deleteSchedule("sch-1");
    });

    expect(result.current.schedules).toEqual([]);
  });

  it("handles delete schedule error", async () => {
    mockListSchedules.mockResolvedValue([sampleSchedule]);
    mockDeleteSchedule.mockRejectedValue(new Error("fail"));

    const { result } = renderHook(() => useSchedules());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.deleteSchedule("sch-1");
    });

    expect(result.current.error).toBe("Failed to delete schedule");
    expect(result.current.schedules).toHaveLength(1);
  });
});
