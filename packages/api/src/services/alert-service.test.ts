import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("node:crypto", () => ({
  default: {
    randomUUID: vi.fn(() => "alert-uuid-001"),
  },
}));

vi.mock("../db/index.js", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("../db/schema.js", () => ({
  alerts: {
    id: "id",
    userId: "user_id",
    severity: "severity",
    status: "status",
    type: "type",
    source: "source",
    createdAt: "created_at",
    $inferSelect: {},
  },
}));

vi.mock("drizzle-orm", () => ({
  eq: vi.fn((_col: unknown, val: unknown) => ({ _type: "eq", val })),
  desc: vi.fn((col: unknown) => ({ _type: "desc", col })),
  sql: vi.fn(),
  and: vi.fn((...args: unknown[]) => ({ _type: "and", args })),
}));

const { db } = await import("../db/index.js");

const {
  createAlert,
  getAlerts,
  getAlert,
  updateAlertStatus,
  deleteAlert,
  getAlertStats,
  getRecentAlerts,
} = await import("./alert-service.js");

const mockAlertRow = {
  id: "alert-001",
  userId: "user-001",
  type: "sensitive_data_leak",
  severity: "high",
  status: "open",
  title: "Test alert",
  description: "Test description",
  source: "dynamic_scan",
  metadata: {},
  findingId: null,
  acknowledgedAt: null,
  resolvedAt: null,
  createdAt: new Date("2026-01-15"),
  updatedAt: new Date("2026-01-15"),
};

function mockSelectChain(result: unknown[]) {
  // Create a thenable that also supports .offset() for chained queries
  function makeLimitResult() {
    const p = Promise.resolve(result);
    return Object.assign(p, {
      offset: vi.fn().mockResolvedValue(result),
    });
  }
  const chain = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockImplementation(() => makeLimitResult()),
    offset: vi.fn().mockResolvedValue(result),
  };
  vi.mocked(db.select).mockReturnValue(chain as never);
  return chain;
}

function mockSelectCountChain(rows: unknown[], count: number) {
  function makeLimitResult() {
    const p = Promise.resolve(rows);
    return Object.assign(p, {
      offset: vi.fn().mockResolvedValue(rows),
    });
  }
  const chain = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockImplementation(() => makeLimitResult()),
  };
  // After the first select (rows), the second select (count) is called
  vi.mocked(db.select)
    .mockReturnValueOnce(chain as never)
    .mockReturnValueOnce({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue([{ count }]),
      }),
    } as never);
  return chain;
}

function mockInsertChain(result: unknown[]) {
  const chain = {
    values: vi.fn().mockReturnThis(),
    returning: vi.fn().mockResolvedValue(result),
  };
  vi.mocked(db.insert).mockReturnValue(chain as never);
  return chain;
}

function mockUpdateChain(result: unknown[]) {
  const chain = {
    set: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    returning: vi.fn().mockResolvedValue(result),
  };
  vi.mocked(db.update).mockReturnValue(chain as never);
  return chain;
}

function mockDeleteChain(result: unknown[]) {
  const chain = {
    where: vi.fn().mockReturnThis(),
    returning: vi.fn().mockResolvedValue(result),
  };
  vi.mocked(db.delete).mockReturnValue(chain as never);
  return chain;
}

describe("alert-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("createAlert", () => {
    it("creates an alert and returns it", async () => {
      mockInsertChain([mockAlertRow]);

      const alert = await createAlert({
        userId: "user-001",
        type: "sensitive_data_leak",
        severity: "high",
        title: "Test alert",
        description: "Test description",
        source: "dynamic_scan",
      });

      expect(alert.id).toBe("alert-001");
      expect(alert.type).toBe("sensitive_data_leak");
      expect(alert.severity).toBe("high");
      expect(alert.status).toBe("open");
      expect(db.insert).toHaveBeenCalled();
    });

    it("creates an alert with metadata and findingId", async () => {
      const rowWithMeta = {
        ...mockAlertRow,
        metadata: { key: "value" },
        findingId: "finding-123",
      };
      const insertChain = mockInsertChain([rowWithMeta]);

      const alert = await createAlert({
        userId: "user-001",
        type: "policy_violation",
        severity: "medium",
        title: "Policy alert",
        description: "Desc",
        source: "static_scan",
        metadata: { key: "value" },
        findingId: "finding-123",
      });

      expect(alert.findingId).toBe("finding-123");
      expect(alert.metadata).toEqual({ key: "value" });
      expect(insertChain.values).toHaveBeenCalled();
    });

    it("throws when insert returns no rows", async () => {
      mockInsertChain([]);

      await expect(
        createAlert({
          userId: "user-001",
          type: "sensitive_data_leak",
          severity: "high",
          title: "Test",
          description: "Desc",
          source: "dynamic_scan",
        }),
      ).rejects.toThrow("Failed to create alert");
    });
  });

  describe("getAlerts", () => {
    it("returns alerts and total for a user", async () => {
      mockSelectCountChain([mockAlertRow], 1);

      const result = await getAlerts("user-001");

      expect(result.alerts).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(result.alerts[0]!.id).toBe("alert-001");
    });

    it("returns empty list when no alerts", async () => {
      mockSelectCountChain([], 0);

      const result = await getAlerts("user-empty");

      expect(result.alerts).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it("passes filters to query", async () => {
      const chain = mockSelectCountChain([mockAlertRow], 1);

      await getAlerts("user-001", {
        severity: "high",
        status: "open",
        type: "sensitive_data_leak",
        source: "dynamic_scan",
        limit: 10,
        offset: 5,
      });

      expect(db.select).toHaveBeenCalled();
      expect(chain.limit).toHaveBeenCalledWith(10);
    });
  });

  describe("getAlert", () => {
    it("returns an alert by ID", async () => {
      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([mockAlertRow]),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      const alert = await getAlert("alert-001");

      expect(alert).not.toBeNull();
      expect(alert!.id).toBe("alert-001");
    });

    it("returns null when not found", async () => {
      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([]),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      const alert = await getAlert("alert-nonexistent");

      expect(alert).toBeNull();
    });
  });

  describe("updateAlertStatus", () => {
    it("updates status to acknowledged with timestamp", async () => {
      const updated = { ...mockAlertRow, status: "acknowledged", acknowledgedAt: new Date() };
      const chain = mockUpdateChain([updated]);

      const result = await updateAlertStatus("alert-001", "acknowledged");

      expect(result).not.toBeNull();
      expect(result!.status).toBe("acknowledged");
      expect(chain.set).toHaveBeenCalledWith(
        expect.objectContaining({ status: "acknowledged" }),
      );
    });

    it("updates status to resolved with timestamp", async () => {
      const updated = { ...mockAlertRow, status: "resolved", resolvedAt: new Date() };
      mockUpdateChain([updated]);

      const result = await updateAlertStatus("alert-001", "resolved");

      expect(result).not.toBeNull();
      expect(result!.status).toBe("resolved");
    });

    it("updates status to dismissed without special timestamp", async () => {
      const updated = { ...mockAlertRow, status: "dismissed" };
      mockUpdateChain([updated]);

      const result = await updateAlertStatus("alert-001", "dismissed");

      expect(result).not.toBeNull();
      expect(result!.status).toBe("dismissed");
    });

    it("returns null when alert not found", async () => {
      mockUpdateChain([]);

      const result = await updateAlertStatus("alert-nonexistent", "resolved");

      expect(result).toBeNull();
    });
  });

  describe("deleteAlert", () => {
    it("deletes an alert and returns true", async () => {
      mockDeleteChain([mockAlertRow]);

      const result = await deleteAlert("alert-001");

      expect(result).toBe(true);
    });

    it("returns false when alert not found", async () => {
      mockDeleteChain([]);

      const result = await deleteAlert("alert-nonexistent");

      expect(result).toBe(false);
    });
  });

  describe("getAlertStats", () => {
    it("returns aggregated stats", async () => {
      const rows = [
        { ...mockAlertRow, status: "open", severity: "high", type: "sensitive_data_leak" },
        { ...mockAlertRow, id: "alert-002", status: "open", severity: "critical", type: "suspicious_command" },
        { ...mockAlertRow, id: "alert-003", status: "resolved", severity: "high", type: "sensitive_data_leak" },
      ];
      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue(rows),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      const stats = await getAlertStats("user-001");

      expect(stats.total).toBe(3);
      expect(stats.byStatus.open).toBe(2);
      expect(stats.byStatus.resolved).toBe(1);
      expect(stats.bySeverity.high).toBe(2);
      expect(stats.bySeverity.critical).toBe(1);
      expect(stats.byType.sensitive_data_leak).toBe(2);
      expect(stats.byType.suspicious_command).toBe(1);
    });

    it("returns empty stats for user with no alerts", async () => {
      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([]),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      const stats = await getAlertStats("user-empty");

      expect(stats.total).toBe(0);
      expect(stats.byStatus.open).toBe(0);
      expect(stats.bySeverity.high).toBe(0);
    });
  });

  describe("getRecentAlerts", () => {
    it("returns recent alerts with default limit", async () => {
      mockSelectChain([mockAlertRow]);

      const alerts = await getRecentAlerts("user-001");

      expect(alerts).toHaveLength(1);
      expect(alerts[0]!.id).toBe("alert-001");
    });

    it("returns recent alerts with custom limit", async () => {
      const chain = mockSelectChain([mockAlertRow]);

      await getRecentAlerts("user-001", 5);

      expect(chain.limit).toHaveBeenCalledWith(5);
    });

    it("returns empty array when no alerts", async () => {
      mockSelectChain([]);

      const alerts = await getRecentAlerts("user-empty");

      expect(alerts).toHaveLength(0);
    });
  });
});
