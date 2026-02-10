import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock drizzle-orm
vi.mock("drizzle-orm", () => ({
  eq: vi.fn((...args: unknown[]) => ["eq", ...args]),
}));

// Mock DB
vi.mock("../db/index.js", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
  },
}));

vi.mock("../db/schema.js", () => ({
  fixes: { id: "fixes.id", findingId: "fixes.findingId" },
  findings: { id: "findings.id" },
  payments: { fixId: "payments.fixId" },
}));

// Mock fix queue
vi.mock("../queue/fix-queue.js", () => ({
  enqueueFix: vi.fn(),
}));

const { db } = await import("../db/index.js");
const { enqueueFix } = await import("../queue/fix-queue.js");
const { getFixPreview, purchaseFix, getFixPatch } = await import("./fix-service.js");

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

    it("redacts long patches showing first 3 and last 3 lines", async () => {
      const longPatch = Array.from({ length: 10 }, (_: unknown, i: number) => `line ${i + 1}`).join("\n");
      mockSelectChain([
        {
          id: "fix-002",
          findingId: "finding-002",
          patchContent: longPatch,
          locCount: 10,
          priceCents: 10,
          status: "completed",
        },
      ]);

      const result = await getFixPreview("finding-002");

      expect(result!.redactedPatch).toContain("line 1");
      expect(result!.redactedPatch).toContain("line 2");
      expect(result!.redactedPatch).toContain("line 3");
      expect(result!.redactedPatch).toContain("line 8");
      expect(result!.redactedPatch).toContain("line 9");
      expect(result!.redactedPatch).toContain("line 10");
      expect(result!.redactedPatch).toContain("@@@ REDACTED @@@");
    });

    it("handles null patchContent gracefully", async () => {
      mockSelectChain([
        {
          id: "fix-003",
          findingId: "finding-003",
          patchContent: null,
          locCount: null,
          priceCents: null,
          status: "completed",
        },
      ]);

      const result = await getFixPreview("finding-003");

      expect(result!.locCount).toBe(0);
      expect(result!.priceCents).toBe(0);
    });
  });

  describe("purchaseFix", () => {
    it("creates a payment record and returns payment info", async () => {
      let selectCallCount = 0;
      vi.mocked(db.select).mockImplementation(() => {
        selectCallCount++;
        const chain = {
          from: vi.fn().mockReturnThis(),
          where: vi.fn().mockResolvedValue([
            { id: "fix-001", priceCents: 500, status: "completed" },
          ]),
        };
        return chain as never;
      });

      mockInsertChain([
        {
          id: "pay-001",
          fixId: "fix-001",
          amountCents: 500,
          currency: "usd",
          status: "pending",
          method: "stripe",
        },
      ]);

      const result = await purchaseFix("fix-001", "stripe");

      expect(result!.paymentId).toBe("pay-001");
      expect(result!.fixId).toBe("fix-001");
      expect(result!.amountCents).toBe(500);
      expect(result!.method).toBe("stripe");
      expect(result!.status).toBe("pending");
    });

    it("returns null when fix not found", async () => {
      vi.mocked(db.select).mockImplementation(() => {
        const chain = {
          from: vi.fn().mockReturnThis(),
          where: vi.fn().mockResolvedValue([]),
        };
        return chain as never;
      });

      const result = await purchaseFix("nonexistent", "stripe");

      expect(result).toBeNull();
    });

    it("throws when payment insert fails", async () => {
      vi.mocked(db.select).mockImplementation(() => {
        const chain = {
          from: vi.fn().mockReturnThis(),
          where: vi.fn().mockResolvedValue([{ id: "fix-001", priceCents: 100 }]),
        };
        return chain as never;
      });

      mockInsertChain([]);

      await expect(purchaseFix("fix-001", "stripe")).rejects.toThrow(
        "Failed to create payment",
      );
    });
  });

  describe("getFixPatch", () => {
    it("returns patch content when payment is completed", async () => {
      let selectCallCount = 0;
      vi.mocked(db.select).mockImplementation(() => {
        selectCallCount++;
        const chain = {
          from: vi.fn().mockReturnThis(),
          where: vi.fn().mockImplementation(() => {
            if (selectCallCount === 1) {
              return Promise.resolve([
                { id: "fix-001", patchContent: "diff --git a/file.ts b/file.ts\n+fixed" },
              ]);
            }
            return Promise.resolve([
              { id: "pay-001", fixId: "fix-001", status: "completed" },
            ]);
          }),
        };
        return chain as never;
      });

      const result = await getFixPatch("fix-001");

      expect(result).toEqual({ patch: "diff --git a/file.ts b/file.ts\n+fixed" });
    });

    it("returns error when fix not found", async () => {
      vi.mocked(db.select).mockImplementation(() => {
        const chain = {
          from: vi.fn().mockReturnThis(),
          where: vi.fn().mockResolvedValue([]),
        };
        return chain as never;
      });

      const result = await getFixPatch("nonexistent");

      expect(result).toEqual({ error: "Fix not found" });
    });

    it("returns patch even when payment not completed (subscription gating at route level)", async () => {
      let selectCallCount = 0;
      vi.mocked(db.select).mockImplementation(() => {
        selectCallCount++;
        const chain = {
          from: vi.fn().mockReturnThis(),
          where: vi.fn().mockImplementation(() => {
            if (selectCallCount === 1) {
              return Promise.resolve([
                { id: "fix-001", patchContent: "some patch" },
              ]);
            }
            return Promise.resolve([
              { id: "pay-001", fixId: "fix-001", status: "pending" },
            ]);
          }),
        };
        return chain as never;
      });

      const result = await getFixPatch("fix-001");

      expect(result).toEqual({ patch: "some patch" });
    });

    it("returns patch even when no payment exists (subscription gating at route level)", async () => {
      let selectCallCount = 0;
      vi.mocked(db.select).mockImplementation(() => {
        selectCallCount++;
        const chain = {
          from: vi.fn().mockReturnThis(),
          where: vi.fn().mockImplementation(() => {
            if (selectCallCount === 1) {
              return Promise.resolve([
                { id: "fix-001", patchContent: "some patch" },
              ]);
            }
            return Promise.resolve([]);
          }),
        };
        return chain as never;
      });

      const result = await getFixPatch("fix-001");

      expect(result).toEqual({ patch: "some patch" });
    });

    it("returns empty string when patchContent is null", async () => {
      let selectCallCount = 0;
      vi.mocked(db.select).mockImplementation(() => {
        selectCallCount++;
        const chain = {
          from: vi.fn().mockReturnThis(),
          where: vi.fn().mockImplementation(() => {
            if (selectCallCount === 1) {
              return Promise.resolve([
                { id: "fix-001", patchContent: null },
              ]);
            }
            return Promise.resolve([
              { id: "pay-001", fixId: "fix-001", status: "completed" },
            ]);
          }),
        };
        return chain as never;
      });

      const result = await getFixPatch("fix-001");

      expect(result).toEqual({ patch: "" });
    });
  });
});
