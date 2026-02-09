import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock drizzle-orm
vi.mock("drizzle-orm", () => ({
  eq: vi.fn((...args: unknown[]) => args),
  sql: vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => ({
    strings,
    values,
  })),
  and: vi.fn((...conditions: unknown[]) => conditions),
}));

// Mock the db module
vi.mock("../db/index.js", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
  },
}));

// Mock schema
vi.mock("../db/schema.js", () => ({
  findings: {
    id: "findings.id",
    fingerprint: "findings.fingerprint",
    source: "findings.source",
  },
  agentActivityLog: {
    userId: "agentActivityLog.userId",
    timestamp: "agentActivityLog.timestamp",
    syncedFromDesktop: "agentActivityLog.syncedFromDesktop",
  },
  ruleVersions: {
    updatedAt: "ruleVersions.updatedAt",
  },
}));

const { db } = await import("../db/index.js");
const {
  syncFindings,
  syncActivity,
  getSyncStatus,
  getLatestRules,
} = await import("./sync-service.js");

describe("sync-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("syncFindings", () => {
    it("accepts new findings and inserts them into the database", async () => {
      // First call: select for duplicate check -> returns empty (no duplicate)
      const selectChain = {
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([]),
          }),
        }),
      };
      vi.mocked(db.select).mockReturnValue(selectChain as any);
      vi.mocked(db.insert).mockReturnValue({
        values: vi.fn().mockResolvedValue(undefined),
      } as any);

      const result = await syncFindings("scan-001", [
        {
          engine: "semgrep",
          ruleId: "xss-001",
          severity: "high",
          filePath: "src/app.ts",
          lineNumber: 42,
          title: "XSS vulnerability",
          description: "Unsanitized user input",
          source: "desktop-watcher",
          fingerprint: "abc123",
        },
      ]);

      expect(result.accepted).toBe(1);
      expect(result.rejected).toBe(0);
      expect(result.errors).toEqual([]);
      expect(db.insert).toHaveBeenCalled();
    });

    it("rejects findings with missing fingerprint", async () => {
      const result = await syncFindings("scan-001", [
        {
          engine: "semgrep",
          ruleId: "xss-001",
          severity: "high",
          filePath: "src/app.ts",
          lineNumber: 42,
          title: "XSS vulnerability",
          description: "Unsanitized user input",
          source: "desktop-watcher",
          fingerprint: "",
        },
      ]);

      expect(result.accepted).toBe(0);
      expect(result.rejected).toBe(1);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0]).toContain("Finding missing fingerprint");
      expect(db.insert).not.toHaveBeenCalled();
    });

    it("rejects duplicate findings by fingerprint", async () => {
      const selectChain = {
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([{ id: "existing-finding" }]),
          }),
        }),
      };
      vi.mocked(db.select).mockReturnValue(selectChain as any);

      const result = await syncFindings("scan-001", [
        {
          engine: "semgrep",
          ruleId: "xss-001",
          severity: "high",
          filePath: "src/app.ts",
          lineNumber: 42,
          title: "XSS vulnerability",
          description: "Unsanitized user input",
          source: "desktop-watcher",
          fingerprint: "already-exists",
        },
      ]);

      expect(result.accepted).toBe(0);
      expect(result.rejected).toBe(1);
      expect(result.errors).toEqual([]);
      expect(db.insert).not.toHaveBeenCalled();
    });

    it("handles a batch with mixed new, duplicate, and missing fingerprint findings", async () => {
      let callCount = 0;
      const selectChain = {
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockImplementation(() => {
              callCount++;
              // Second call returns a duplicate
              if (callCount === 2) return Promise.resolve([{ id: "dup" }]);
              return Promise.resolve([]);
            }),
          }),
        }),
      };
      vi.mocked(db.select).mockReturnValue(selectChain as any);
      vi.mocked(db.insert).mockReturnValue({
        values: vi.fn().mockResolvedValue(undefined),
      } as any);

      const result = await syncFindings("scan-001", [
        {
          engine: "semgrep",
          ruleId: "r1",
          severity: "high",
          filePath: "a.ts",
          lineNumber: 1,
          title: "t1",
          description: "d1",
          source: "desktop-watcher",
          fingerprint: "new-fp",
        },
        {
          engine: "semgrep",
          ruleId: "r2",
          severity: "high",
          filePath: "b.ts",
          lineNumber: 2,
          title: "t2",
          description: "d2",
          source: "desktop-watcher",
          fingerprint: "dup-fp",
        },
        {
          engine: "semgrep",
          ruleId: "r3",
          severity: "high",
          filePath: "c.ts",
          lineNumber: 3,
          title: "t3",
          description: "d3",
          source: "desktop-watcher",
          fingerprint: "",
        },
      ]);

      expect(result.accepted).toBe(1);
      expect(result.rejected).toBe(2);
      expect(result.errors).toHaveLength(1);
    });

    it("returns all zeros for empty items array", async () => {
      const result = await syncFindings("scan-001", []);

      expect(result.accepted).toBe(0);
      expect(result.rejected).toBe(0);
      expect(result.errors).toEqual([]);
      expect(db.select).not.toHaveBeenCalled();
      expect(db.insert).not.toHaveBeenCalled();
    });

    it("includes ruleId in error when fingerprint is missing", async () => {
      const result = await syncFindings("scan-001", [
        {
          engine: "semgrep",
          ruleId: "sql-injection-005",
          severity: "high",
          filePath: "a.ts",
          lineNumber: 1,
          title: "SQL Injection",
          description: "desc",
          source: "desktop-watcher",
          fingerprint: "",
        },
      ]);

      expect(result.errors[0]).toContain("sql-injection-005");
    });

    it("reports 'unknown' in error when ruleId is also missing", async () => {
      const result = await syncFindings("scan-001", [
        {
          engine: "semgrep",
          ruleId: undefined as any,
          severity: "high",
          filePath: "a.ts",
          lineNumber: 1,
          title: "Vulnerability",
          description: "desc",
          source: "desktop-watcher",
          fingerprint: "",
        },
      ]);

      expect(result.errors[0]).toContain("unknown");
    });

    it("stores owaspCategory and cweId as null when not provided", async () => {
      const selectChain = {
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([]),
          }),
        }),
      };
      vi.mocked(db.select).mockReturnValue(selectChain as any);
      const valuesMock = vi.fn().mockResolvedValue(undefined);
      vi.mocked(db.insert).mockReturnValue({ values: valuesMock } as any);

      await syncFindings("scan-001", [
        {
          engine: "semgrep",
          ruleId: "r1",
          severity: "high",
          filePath: "a.ts",
          lineNumber: 1,
          title: "t",
          description: "d",
          source: "desktop-watcher",
          fingerprint: "fp-1",
        },
      ]);

      expect(valuesMock).toHaveBeenCalledWith(
        expect.objectContaining({
          owaspCategory: null,
          cweId: null,
        }),
      );
    });
  });

  describe("syncActivity", () => {
    it("inserts activity entries and returns accepted count", async () => {
      vi.mocked(db.insert).mockReturnValue({
        values: vi.fn().mockResolvedValue(undefined),
      } as any);

      const result = await syncActivity("user-001", [
        {
          id: "act-001",
          timestamp: "2026-02-09T12:00:00.000Z",
          agentName: "claude-agent",
          pid: 1234,
          action: "file_write",
          target: "/home/user/project/main.ts",
          riskScore: 75,
          blocked: false,
        },
      ]);

      expect(result.accepted).toBe(1);
      expect(result.rejected).toBe(0);
      expect(result.errors).toEqual([]);
    });

    it("captures insert errors and reports them in errors array", async () => {
      vi.mocked(db.insert).mockReturnValue({
        values: vi
          .fn()
          .mockRejectedValue(new Error("constraint violation")),
      } as any);

      const result = await syncActivity("user-001", [
        {
          id: "act-001",
          timestamp: "2026-02-09T12:00:00.000Z",
          agentName: "claude-agent",
          pid: 1234,
          action: "file_write",
          target: "/home/user/project/main.ts",
          riskScore: 75,
          blocked: false,
        },
      ]);

      expect(result.accepted).toBe(0);
      expect(result.rejected).toBe(1);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0]).toContain("act-001");
      expect(result.errors[0]).toContain("constraint violation");
    });

    it("returns zeros for empty entries array", async () => {
      const result = await syncActivity("user-001", []);

      expect(result.accepted).toBe(0);
      expect(result.rejected).toBe(0);
      expect(result.errors).toEqual([]);
    });

    it("handles mixed success and failure in batch", async () => {
      let callCount = 0;
      vi.mocked(db.insert).mockReturnValue({
        values: vi.fn().mockImplementation(() => {
          callCount++;
          if (callCount === 2) {
            return Promise.reject(new Error("duplicate"));
          }
          return Promise.resolve(undefined);
        }),
      } as any);

      const result = await syncActivity("user-001", [
        {
          id: "act-001",
          timestamp: "2026-02-09T12:00:00.000Z",
          agentName: "a1",
          pid: 1,
          action: "spawn",
          target: "t1",
          riskScore: 10,
          blocked: false,
        },
        {
          id: "act-002",
          timestamp: "2026-02-09T12:01:00.000Z",
          agentName: "a2",
          pid: 2,
          action: "exec",
          target: "t2",
          riskScore: 90,
          blocked: true,
        },
        {
          id: "act-003",
          timestamp: "2026-02-09T12:02:00.000Z",
          agentName: "a3",
          pid: 3,
          action: "network",
          target: "t3",
          riskScore: 50,
          blocked: false,
        },
      ]);

      expect(result.accepted).toBe(2);
      expect(result.rejected).toBe(1);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0]).toContain("act-002");
    });

    it("sets syncedFromDesktop to true on insert", async () => {
      const valuesMock = vi.fn().mockResolvedValue(undefined);
      vi.mocked(db.insert).mockReturnValue({ values: valuesMock } as any);

      await syncActivity("user-001", [
        {
          id: "act-001",
          timestamp: "2026-02-09T12:00:00.000Z",
          agentName: "claude-agent",
          pid: 1234,
          action: "file_write",
          target: "/path",
          riskScore: 50,
          blocked: false,
        },
      ]);

      expect(valuesMock).toHaveBeenCalledWith(
        expect.objectContaining({
          syncedFromDesktop: true,
          userId: "user-001",
        }),
      );
    });

    it("handles non-Error thrown objects gracefully", async () => {
      vi.mocked(db.insert).mockReturnValue({
        values: vi.fn().mockRejectedValue("string-error"),
      } as any);

      const result = await syncActivity("user-001", [
        {
          id: "act-001",
          timestamp: "2026-02-09T12:00:00.000Z",
          agentName: "agent",
          pid: 1,
          action: "spawn",
          target: "t",
          riskScore: 10,
          blocked: false,
        },
      ]);

      expect(result.rejected).toBe(1);
      expect(result.errors[0]).toContain("unknown");
    });
  });

  describe("getSyncStatus", () => {
    it("returns sync status with last sync time and counts", async () => {
      let selectCallCount = 0;
      vi.mocked(db.select).mockImplementation(() => {
        selectCallCount++;
        if (selectCallCount === 1) {
          // lastActivity query
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue([
                    { timestamp: new Date("2026-02-09T12:00:00.000Z") },
                  ]),
                }),
              }),
            }),
          } as any;
        }
        if (selectCallCount === 2) {
          // findingCount query
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([{ count: 5 }]),
            }),
          } as any;
        }
        // activityCount query
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ count: 10 }]),
          }),
        } as any;
      });

      const status = await getSyncStatus("user-001");

      expect(status.lastSyncAt).toBe("2026-02-09T12:00:00.000Z");
      expect(status.pendingFindings).toBe(5);
      expect(status.pendingActivities).toBe(10);
    });

    it("returns null lastSyncAt when no previous sync exists", async () => {
      let selectCallCount = 0;
      vi.mocked(db.select).mockImplementation(() => {
        selectCallCount++;
        if (selectCallCount === 1) {
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue([]),
                }),
              }),
            }),
          } as any;
        }
        if (selectCallCount === 2) {
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([]),
            }),
          } as any;
        }
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([]),
          }),
        } as any;
      });

      const status = await getSyncStatus("user-001");

      expect(status.lastSyncAt).toBeNull();
      expect(status.pendingFindings).toBe(0);
      expect(status.pendingActivities).toBe(0);
    });
  });

  describe("getLatestRules", () => {
    it("returns rule versions from the database ordered by updatedAt", async () => {
      const mockRows = [
        {
          ruleId: "rule-001",
          version: 2,
          content: "rule content",
          updatedAt: new Date("2026-02-09T10:00:00.000Z"),
        },
        {
          ruleId: "rule-002",
          version: 1,
          content: "other content",
          updatedAt: new Date("2026-02-08T10:00:00.000Z"),
        },
      ];

      vi.mocked(db.select).mockReturnValue({
        from: vi.fn().mockReturnValue({
          orderBy: vi.fn().mockResolvedValue(mockRows),
        }),
      } as any);

      const rules = await getLatestRules();

      expect(rules).toHaveLength(2);
      expect(rules[0]!.ruleId).toBe("rule-001");
      expect(rules[0]!.version).toBe(2);
      expect(rules[0]!.updatedAt).toBe("2026-02-09T10:00:00.000Z");
      expect(rules[1]!.ruleId).toBe("rule-002");
    });

    it("returns empty array when no rules exist", async () => {
      vi.mocked(db.select).mockReturnValue({
        from: vi.fn().mockReturnValue({
          orderBy: vi.fn().mockResolvedValue([]),
        }),
      } as any);

      const rules = await getLatestRules();

      expect(rules).toEqual([]);
    });

    it("handles null updatedAt gracefully", async () => {
      vi.mocked(db.select).mockReturnValue({
        from: vi.fn().mockReturnValue({
          orderBy: vi.fn().mockResolvedValue([
            {
              ruleId: "rule-001",
              version: 1,
              content: "content",
              updatedAt: null,
            },
          ]),
        }),
      } as any);

      const rules = await getLatestRules();

      expect(rules[0]!.updatedAt).toBe("");
    });
  });
});
