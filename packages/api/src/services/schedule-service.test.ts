import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the db module with separate mock chains per operation
const mockInsert = vi.fn();
const mockSelect = vi.fn();
const mockUpdate = vi.fn();
const mockDeleteFn = vi.fn();

vi.mock("../db/index.js", () => ({
  db: {
    insert: (...args: unknown[]) => mockInsert(...args),
    select: (...args: unknown[]) => mockSelect(...args),
    update: (...args: unknown[]) => mockUpdate(...args),
    delete: (...args: unknown[]) => mockDeleteFn(...args),
  },
}));

vi.mock("../db/schema.js", () => ({
  schedules: {
    id: "id",
    userId: "user_id",
    enabled: "enabled",
    nextRunAt: "next_run_at",
  },
}));

function chainInsert(returnVal: unknown[]) {
  const mockReturning = vi.fn().mockResolvedValue(returnVal);
  const mockValues = vi.fn().mockReturnValue({ returning: mockReturning });
  mockInsert.mockReturnValue({ values: mockValues });
}

function chainSelect(returnVal: unknown[]) {
  const mockWhere = vi.fn().mockResolvedValue(returnVal);
  const mockFrom = vi.fn().mockReturnValue({ where: mockWhere });
  mockSelect.mockReturnValue({ from: mockFrom });
}

function chainSelectOnce(returnVal: unknown[]) {
  const mockWhere = vi.fn().mockResolvedValue(returnVal);
  const mockFrom = vi.fn().mockReturnValue({ where: mockWhere });
  mockSelect.mockReturnValueOnce({ from: mockFrom });
}

function chainUpdate(returnVal: unknown[]) {
  const mockReturning = vi.fn().mockResolvedValue(returnVal);
  const mockWhere = vi.fn().mockReturnValue({ returning: mockReturning });
  const mockSet = vi.fn().mockReturnValue({ where: mockWhere });
  mockUpdate.mockReturnValue({ set: mockSet });
}

function chainUpdateNoReturn() {
  const mockWhere = vi.fn().mockResolvedValue(undefined);
  const mockSet = vi.fn().mockReturnValue({ where: mockWhere });
  mockUpdate.mockReturnValue({ set: mockSet });
}

function chainDelete() {
  const mockWhere = vi.fn().mockResolvedValue(undefined);
  mockDeleteFn.mockReturnValue({ where: mockWhere });
}

const {
  createSchedule,
  listSchedules,
  getSchedule,
  updateSchedule,
  deleteSchedule,
  getReadySchedules,
  markScheduleRun,
  computeNextRun,
} = await import("./schedule-service.js");

const now = new Date("2026-01-15T12:00:00.000Z");

function makeRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "sched-001",
    userId: "user-001",
    repoUrl: "https://github.com/test/repo",
    cronExpression: "0 0 * * *",
    engines: ["semgrep", "trivy", "osv-scanner"],
    enabled: true,
    lastRunAt: null,
    nextRunAt: new Date("2026-01-16T00:00:00.000Z"),
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe("schedule-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("computeNextRun", () => {
    it("computes next run for daily at midnight", () => {
      const from = new Date("2026-01-15T12:00:00.000Z");
      const next = computeNextRun("0 0 * * *", from);
      expect(next.getUTCHours()).toBe(0);
      expect(next.getUTCMinutes()).toBe(0);
      expect(next > from).toBe(true);
    });

    it("computes next run for every hour at :30", () => {
      const from = new Date("2026-01-15T12:00:00.000Z");
      const next = computeNextRun("30 * * * *", from);
      expect(next.getUTCMinutes()).toBe(30);
      expect(next > from).toBe(true);
    });

    it("defaults to 1 hour for invalid cron", () => {
      const from = new Date("2026-01-15T12:00:00.000Z");
      const next = computeNextRun("invalid", from);
      const diff = next.getTime() - from.getTime();
      expect(diff).toBe(3600_000);
    });

    it("advances to next day when time already passed", () => {
      const from = new Date("2026-01-15T13:00:00.000Z");
      const next = computeNextRun("0 12 * * *", from);
      expect(next.getUTCDate()).toBe(16);
      expect(next.getUTCHours()).toBe(12);
    });
  });

  describe("createSchedule", () => {
    it("creates a schedule with default engines", async () => {
      const row = makeRow();
      chainInsert([row]);

      const result = await createSchedule({
        userId: "user-001",
        repoUrl: "https://github.com/test/repo",
        cronExpression: "0 0 * * *",
      });

      expect(result.id).toBe("sched-001");
      expect(result.userId).toBe("user-001");
      expect(result.repoUrl).toBe("https://github.com/test/repo");
      expect(result.engines).toEqual(["semgrep", "trivy", "osv-scanner"]);
      expect(result.enabled).toBe(true);
      expect(mockInsert).toHaveBeenCalled();
    });

    it("creates a schedule with custom engines", async () => {
      const row = makeRow({ engines: ["semgrep"] });
      chainInsert([row]);

      const result = await createSchedule({
        userId: "user-001",
        repoUrl: "https://github.com/test/repo",
        cronExpression: "0 0 * * *",
        engines: ["semgrep"],
      });

      expect(result.engines).toEqual(["semgrep"]);
    });

    it("throws when insert fails", async () => {
      chainInsert([]);

      await expect(
        createSchedule({
          userId: "user-001",
          repoUrl: "https://github.com/test/repo",
          cronExpression: "0 0 * * *",
        }),
      ).rejects.toThrow("Failed to create schedule");
    });
  });

  describe("listSchedules", () => {
    it("returns schedules for user", async () => {
      chainSelect([makeRow(), makeRow({ id: "sched-002" })]);

      const results = await listSchedules("user-001");

      expect(results).toHaveLength(2);
      expect(results[0]!.id).toBe("sched-001");
      expect(results[1]!.id).toBe("sched-002");
    });

    it("returns empty array when no schedules", async () => {
      chainSelect([]);

      const results = await listSchedules("user-001");

      expect(results).toEqual([]);
    });
  });

  describe("getSchedule", () => {
    it("returns schedule by id", async () => {
      chainSelect([makeRow()]);

      const result = await getSchedule("sched-001");

      expect(result).not.toBeNull();
      expect(result!.id).toBe("sched-001");
    });

    it("returns null when not found", async () => {
      chainSelect([]);

      const result = await getSchedule("nonexistent");

      expect(result).toBeNull();
    });
  });

  describe("updateSchedule", () => {
    it("updates schedule fields", async () => {
      // First call: ownership check select returns the row
      chainSelectOnce([makeRow()]);
      // Then: update returns the updated row
      const updatedRow = makeRow({ cronExpression: "30 * * * *" });
      chainUpdate([updatedRow]);

      const result = await updateSchedule("sched-001", "user-001", {
        cronExpression: "30 * * * *",
      });

      expect(result).not.toBeNull();
      expect(mockUpdate).toHaveBeenCalled();
    });

    it("returns null when not found or wrong user", async () => {
      chainSelect([]);

      const result = await updateSchedule("sched-001", "wrong-user", {
        enabled: false,
      });

      expect(result).toBeNull();
    });
  });

  describe("deleteSchedule", () => {
    it("deletes schedule owned by user", async () => {
      chainSelectOnce([makeRow()]);
      chainDelete();

      const result = await deleteSchedule("sched-001", "user-001");

      expect(result).toBe(true);
    });

    it("returns false when not found or wrong user", async () => {
      chainSelect([]);

      const result = await deleteSchedule("sched-001", "wrong-user");

      expect(result).toBe(false);
    });
  });

  describe("getReadySchedules", () => {
    it("returns enabled schedules with past nextRunAt", async () => {
      chainSelect([makeRow()]);

      const results = await getReadySchedules();

      expect(results).toHaveLength(1);
      expect(mockSelect).toHaveBeenCalled();
    });

    it("returns empty array when no schedules are ready", async () => {
      chainSelect([]);

      const results = await getReadySchedules();

      expect(results).toEqual([]);
    });

    it("returns multiple ready schedules", async () => {
      chainSelect([
        makeRow({ id: "sched-001" }),
        makeRow({ id: "sched-002" }),
        makeRow({ id: "sched-003" }),
      ]);

      const results = await getReadySchedules();

      expect(results).toHaveLength(3);
      expect(results[0]!.id).toBe("sched-001");
      expect(results[2]!.id).toBe("sched-003");
    });

    it("converts dates to ISO strings in returned records", async () => {
      const row = makeRow({
        lastRunAt: new Date("2026-01-14T12:00:00.000Z"),
        nextRunAt: new Date("2026-01-15T00:00:00.000Z"),
      });
      chainSelect([row]);

      const results = await getReadySchedules();

      expect(results[0]!.lastRunAt).toBe("2026-01-14T12:00:00.000Z");
      expect(results[0]!.nextRunAt).toBe("2026-01-15T00:00:00.000Z");
    });
  });

  describe("markScheduleRun", () => {
    it("updates lastRunAt and nextRunAt", async () => {
      chainUpdateNoReturn();

      await markScheduleRun("sched-001", "0 0 * * *");

      expect(mockUpdate).toHaveBeenCalled();
    });

    it("calls update with the schedule id", async () => {
      const mockWhere = vi.fn().mockResolvedValue(undefined);
      const mockSet = vi.fn().mockReturnValue({ where: mockWhere });
      mockUpdate.mockReturnValue({ set: mockSet });

      await markScheduleRun("sched-specific", "30 * * * *");

      expect(mockUpdate).toHaveBeenCalled();
      expect(mockSet).toHaveBeenCalledWith(
        expect.objectContaining({
          lastRunAt: expect.any(Date),
          nextRunAt: expect.any(Date),
          updatedAt: expect.any(Date),
        }),
      );
    });
  });

  describe("computeNextRun - additional", () => {
    it("handles every-minute cron (* * * * *)", () => {
      const from = new Date("2026-01-15T12:30:00.000Z");
      const next = computeNextRun("* * * * *", from);
      // Should be at least 1 minute forward
      expect(next.getTime()).toBeGreaterThan(from.getTime());
      expect(next.getTime() - from.getTime()).toBeLessThanOrEqual(60_000);
    });

    it("defaults to 1 hour for cron with wrong number of parts", () => {
      const from = new Date("2026-01-15T12:00:00.000Z");

      // Too few parts
      const next1 = computeNextRun("0 0", from);
      expect(next1.getTime() - from.getTime()).toBe(3600_000);

      // Too many parts
      const next2 = computeNextRun("0 0 * * * *", from);
      expect(next2.getTime() - from.getTime()).toBe(3600_000);
    });

    it("handles cron at specific hour in the future today", () => {
      const from = new Date("2026-01-15T08:00:00.000Z");
      const next = computeNextRun("0 14 * * *", from);
      expect(next.getUTCHours()).toBe(14);
      expect(next.getUTCMinutes()).toBe(0);
      expect(next.getUTCDate()).toBe(15); // same day
    });

    it("wraps hour when minute already passed", () => {
      const from = new Date("2026-01-15T12:45:00.000Z");
      const next = computeNextRun("30 * * * *", from);
      expect(next.getUTCMinutes()).toBe(30);
      expect(next.getUTCHours()).toBe(13); // next hour
    });

    it("defaults to empty string for null cron expression", () => {
      const from = new Date("2026-01-15T12:00:00.000Z");
      const next = computeNextRun("", from);
      expect(next.getTime() - from.getTime()).toBe(3600_000);
    });
  });

  describe("createSchedule - additional", () => {
    it("creates a schedule with enabled=false", async () => {
      const row = makeRow({ enabled: false });
      chainInsert([row]);

      const result = await createSchedule({
        userId: "user-001",
        repoUrl: "https://github.com/test/repo",
        cronExpression: "0 0 * * *",
        enabled: false,
      });

      expect(result.enabled).toBe(false);
    });
  });

  describe("updateSchedule - additional", () => {
    it("preserves existing cron when not updating cron", async () => {
      chainSelectOnce([makeRow()]);
      const updatedRow = makeRow({ engines: ["trivy"] });
      chainUpdate([updatedRow]);

      const result = await updateSchedule("sched-001", "user-001", {
        engines: ["trivy"],
      });

      expect(result).not.toBeNull();
      expect(result!.cronExpression).toBe("0 0 * * *");
    });
  });

  describe("toRecord edge cases", () => {
    it("uses default engines when row engines is null", async () => {
      chainSelect([makeRow({ engines: null })]);

      const result = await getSchedule("sched-001");

      expect(result!.engines).toEqual(["semgrep", "trivy", "osv-scanner"]);
    });

    it("handles null lastRunAt", async () => {
      chainSelect([makeRow({ lastRunAt: null })]);

      const result = await getSchedule("sched-001");

      expect(result!.lastRunAt).toBeNull();
    });

    it("handles null createdAt", async () => {
      chainSelect([makeRow({ createdAt: null })]);

      const result = await getSchedule("sched-001");

      expect(result!.createdAt).toBe("");
    });
  });
});
