import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("node:crypto", () => ({
  default: {
    randomUUID: vi.fn(() => "event-uuid-001"),
    createHash: vi.fn(() => ({
      update: vi.fn().mockReturnThis(),
      digest: vi.fn(() => "abc123hash"),
    })),
  },
}));

vi.mock("../db/index.js", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
  },
}));

vi.mock("../db/schema.js", () => ({
  ioEvents: {
    id: "id",
    userId: "user_id",
    eventType: "event_type",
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

vi.mock("@clawsec/scanner", () => ({
  detectSensitiveData: vi.fn(() => []),
}));

vi.mock("./alert-service.js", () => ({
  createAlert: vi.fn(() =>
    Promise.resolve({
      id: "alert-auto-001",
      userId: "user-001",
      type: "sensitive_data_leak",
      severity: "high",
      status: "open",
      title: "Sensitive data detected",
      description: "Detected patterns: aws_key",
      source: "dynamic_scan",
      metadata: {},
      findingId: null,
      acknowledgedAt: null,
      resolvedAt: null,
      createdAt: "2026-01-15",
      updatedAt: "2026-01-15",
    }),
  ),
}));

const { db } = await import("../db/index.js");
const { detectSensitiveData } = await import("@clawsec/scanner");
const { createAlert } = await import("./alert-service.js");

const { ingestEvent, getEvents, getEventStats } = await import(
  "./dynamic-scan-service.js"
);

const mockEventRow = {
  id: "event-001",
  userId: "user-001",
  agentName: "claude-code",
  pid: 1234,
  eventType: "stdout",
  content: "Hello world",
  contentHash: "abc123hash",
  detections: [],
  alertId: null,
  source: "desktop-agent",
  createdAt: new Date("2026-01-15"),
};

function mockInsertChain(result: unknown[]) {
  const chain = {
    values: vi.fn().mockReturnThis(),
    returning: vi.fn().mockResolvedValue(result),
  };
  vi.mocked(db.insert).mockReturnValue(chain as never);
  return chain;
}

describe("dynamic-scan-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(detectSensitiveData).mockReturnValue([]);
  });

  describe("ingestEvent", () => {
    it("ingests an event without detections", async () => {
      mockInsertChain([mockEventRow]);

      const result = await ingestEvent("user-001", {
        agentName: "claude-code",
        pid: 1234,
        eventType: "stdout",
        content: "Hello world",
      });

      expect(result.event.id).toBe("event-001");
      expect(result.event.contentHash).toBe("abc123hash");
      expect(result.alert).toBeNull();
      expect(createAlert).not.toHaveBeenCalled();
    });

    it("ingests an event with detections and auto-creates alert", async () => {
      vi.mocked(detectSensitiveData).mockReturnValue([
        { patternId: "aws_key", patternName: "aws_key", severity: "critical", confidence: 0.95, category: "api_token", matchedText: "AKIA***", startIndex: 0, endIndex: 20 },
      ] as never);
      const eventWithAlert = { ...mockEventRow, alertId: "alert-auto-001", detections: [{ pattern: "aws_key", confidence: 0.95 }] as never };
      mockInsertChain([eventWithAlert]);

      const result = await ingestEvent("user-001", {
        agentName: "claude-code",
        pid: 1234,
        eventType: "stdout",
        content: "AKIAIOSFODNN7EXAMPLE",
      });

      expect(result.alert).not.toBeNull();
      expect(result.alert!.id).toBe("alert-auto-001");
      expect(createAlert).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "user-001",
          type: "sensitive_data_leak",
          severity: "high",
          source: "dynamic_scan",
        }),
      );
    });

    it("ingests an event with custom source", async () => {
      mockInsertChain([{ ...mockEventRow, source: "custom-agent" }]);

      const result = await ingestEvent("user-001", {
        agentName: "claude-code",
        eventType: "command_exec",
        content: "ls -la",
        source: "custom-agent",
      });

      expect(result.event.source).toBe("custom-agent");
    });

    it("throws when insert returns no rows", async () => {
      mockInsertChain([]);

      await expect(
        ingestEvent("user-001", {
          agentName: "claude-code",
          eventType: "stdout",
          content: "test",
        }),
      ).rejects.toThrow("Failed to insert IO event");
    });

    it("hashes content with sha256", async () => {
      mockInsertChain([mockEventRow]);

      await ingestEvent("user-001", {
        agentName: "test-agent",
        eventType: "stdout",
        content: "some content to hash",
      });

      expect(db.insert).toHaveBeenCalled();
    });

    it("handles multiple detections", async () => {
      vi.mocked(detectSensitiveData).mockReturnValue([
        { patternId: "aws_key", patternName: "aws_key", severity: "critical", confidence: 0.95, category: "api_token", matchedText: "AKIA***", startIndex: 0, endIndex: 20 },
        { patternId: "private_key", patternName: "private_key", severity: "critical", confidence: 0.9, category: "crypto_key", matchedText: "-----***", startIndex: 21, endIndex: 60 },
      ] as never);

      mockInsertChain([{
        ...mockEventRow,
        alertId: "alert-auto-001",
        detections: [
          { pattern: "aws_key", confidence: 0.95 },
          { pattern: "private_key", confidence: 0.9 },
        ],
      }]);

      const result = await ingestEvent("user-001", {
        agentName: "claude-code",
        eventType: "stdout",
        content: "AKIAIOSFODNN7EXAMPLE\n-----BEGIN RSA PRIVATE KEY-----",
      });

      expect(result.alert).not.toBeNull();
      expect(createAlert).toHaveBeenCalledWith(
        expect.objectContaining({
          description: "Detected patterns: aws_key, private_key",
        }),
      );
    });
  });

  describe("getEvents", () => {
    it("returns events and total for a user", async () => {
      let callCount = 0;
      vi.mocked(db.select).mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockReturnValue({
                  limit: vi.fn().mockReturnValue({
                    offset: vi.fn().mockResolvedValue([mockEventRow]),
                  }),
                }),
              }),
            }),
          } as never;
        }
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ count: 1 }]),
          }),
        } as never;
      });

      const result = await getEvents("user-001");

      expect(result.events).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it("returns empty list when no events", async () => {
      let callCount = 0;
      vi.mocked(db.select).mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockReturnValue({
                  limit: vi.fn().mockReturnValue({
                    offset: vi.fn().mockResolvedValue([]),
                  }),
                }),
              }),
            }),
          } as never;
        }
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ count: 0 }]),
          }),
        } as never;
      });

      const result = await getEvents("user-empty");

      expect(result.events).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it("filters by hasDetections=true", async () => {
      const eventWithDets = { ...mockEventRow, detections: [{ pattern: "key", confidence: 0.9 }] };
      let callCount = 0;
      vi.mocked(db.select).mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockReturnValue({
                  limit: vi.fn().mockReturnValue({
                    offset: vi.fn().mockResolvedValue([mockEventRow, eventWithDets]),
                  }),
                }),
              }),
            }),
          } as never;
        }
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ count: 2 }]),
          }),
        } as never;
      });

      const result = await getEvents("user-001", { hasDetections: true });

      expect(result.events).toHaveLength(1);
      expect(result.events[0]!.detections.length).toBeGreaterThan(0);
    });

    it("filters by hasDetections=false", async () => {
      const eventWithDets = { ...mockEventRow, detections: [{ pattern: "key", confidence: 0.9 }] };
      let callCount = 0;
      vi.mocked(db.select).mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockReturnValue({
                  limit: vi.fn().mockReturnValue({
                    offset: vi.fn().mockResolvedValue([mockEventRow, eventWithDets]),
                  }),
                }),
              }),
            }),
          } as never;
        }
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ count: 2 }]),
          }),
        } as never;
      });

      const result = await getEvents("user-001", { hasDetections: false });

      expect(result.events).toHaveLength(1);
      expect(result.events[0]!.detections).toHaveLength(0);
    });
  });

  describe("getEventStats", () => {
    it("returns stats for a user", async () => {
      const rows = [
        { ...mockEventRow, eventType: "stdout", detections: [], alertId: null },
        { ...mockEventRow, id: "ev-2", eventType: "stdout", detections: [{ pattern: "key", confidence: 0.9 }], alertId: "alert-001" },
        { ...mockEventRow, id: "ev-3", eventType: "command_exec", detections: [], alertId: null },
      ];
      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue(rows),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      const stats = await getEventStats("user-001");

      expect(stats.totalEvents).toBe(3);
      expect(stats.eventsWithDetections).toBe(1);
      expect(stats.alertsGenerated).toBe(1);
      expect(stats.byEventType.stdout).toBe(2);
      expect(stats.byEventType.command_exec).toBe(1);
    });

    it("returns empty stats when no events", async () => {
      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([]),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      const stats = await getEventStats("user-empty");

      expect(stats.totalEvents).toBe(0);
      expect(stats.eventsWithDetections).toBe(0);
      expect(stats.alertsGenerated).toBe(0);
    });
  });
});
