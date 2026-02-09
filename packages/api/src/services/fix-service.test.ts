import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock DB
vi.mock("../db/index.js", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
  },
}));

// Mock fix queue
vi.mock("../queue/fix-queue.js", () => ({
  enqueueFix: vi.fn(),
}));

const { db } = await import("../db/index.js");
const { enqueueFix } = await import("../queue/fix-queue.js");
const { getFixPreview } = await import("./fix-service.js");

// Helper to build fluent query chains
function mockSelectChain(rows: unknown[]) {
  const chain = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockResolvedValue(rows),
  };
  vi.mocked(db.select).mockReturnValue(chain as never);
  return chain;
}

function mockInsertChain(rows: unknown[]) {
  const chain = {
    values: vi.fn().mockReturnThis(),
    returning: vi.fn().mockResolvedValue(rows),
  };
  vi.mocked(db.insert).mockReturnValue(chain as never);
  return chain;
}

describe("fix-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getFixPreview", () => {
    it("returns existing fix preview when fix exists", async () => {
      mockSelectChain([
        {
          id: "fix-001",
          findingId: "finding-001",
          patchContent: "line1\nline2\nline3",
          locCount: 3,
          priceCents: 3,
          status: "completed",
        },
      ]);

      const result = await getFixPreview("finding-001");

      expect(result).toEqual({
        findingId: "finding-001",
        fixId: "fix-001",
        redactedPatch: "@@@ REDACTED @@@\n@@@ REDACTED @@@\n@@@ REDACTED @@@",
        locCount: 3,
        priceCents: 3,
        currency: "usd",
      });
      expect(enqueueFix).not.toHaveBeenCalled();
    });

    it("creates a new fix and enqueues when no fix exists but finding exists", async () => {
      // First select (fixes) returns empty, second select (findings) returns finding
      let selectCallCount = 0;
      vi.mocked(db.select).mockImplementation(() => {
        selectCallCount++;
        const chain = {
          from: vi.fn().mockReturnThis(),
          where: vi.fn().mockImplementation(() => {
            if (selectCallCount === 1) return Promise.resolve([]);
            return Promise.resolve([{ id: "finding-001", scanId: "scan-001" }]);
          }),
        };
        return chain as never;
      });

      mockInsertChain([{ id: "fix-new", findingId: "finding-001", status: "pending" }]);

      const result = await getFixPreview("finding-001");

      expect(result).toEqual({
        findingId: "finding-001",
        fixId: "fix-new",
        redactedPatch: "",
        locCount: 0,
        priceCents: 0,
        currency: "usd",
      });
      expect(enqueueFix).toHaveBeenCalledWith("fix-new", "finding-001", "scan-001");
    });

    it("returns null when finding does not exist", async () => {
      // Both selects return empty
      vi.mocked(db.select).mockImplementation(() => {
        const chain = {
          from: vi.fn().mockReturnThis(),
          where: vi.fn().mockResolvedValue([]),
        };
        return chain as never;
      });

      const result = await getFixPreview("nonexistent");

      expect(result).toBeNull();
      expect(enqueueFix).not.toHaveBeenCalled();
    });
  });
});
