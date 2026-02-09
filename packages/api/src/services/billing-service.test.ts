import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock drizzle-orm
vi.mock("drizzle-orm", () => ({
  eq: vi.fn((...args: unknown[]) => args),
  sql: vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => ({
    strings,
    values,
  })),
  and: vi.fn((...conditions: unknown[]) => conditions),
  gte: vi.fn((...args: unknown[]) => args),
}));

// Mock DB
vi.mock("../db/index.js", () => ({
  db: {
    select: vi.fn(),
  },
}));

// Mock schema
vi.mock("../db/schema.js", () => ({
  payments: {
    id: "payments.id",
    fixId: "payments.fixId",
    amountCents: "payments.amountCents",
    method: "payments.method",
    status: "payments.status",
    createdAt: "payments.createdAt",
  },
  fixes: {
    id: "fixes.id",
    locCount: "fixes.locCount",
  },
}));

const { db } = await import("../db/index.js");
const { getBillingStats, getBillingHistory } = await import(
  "./billing-service.js"
);

describe("getBillingStats", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns stats from aggregated query", async () => {
    const chain = {
      from: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([
        { totalCents: 5000, totalLoc: 500, paymentCount: 10 },
      ]),
    };
    vi.mocked(db.select).mockReturnValue(chain as never);

    const result = await getBillingStats();

    expect(result.totalSpent).toBe(50);
    expect(result.totalLoc).toBe(500);
    expect(result.paymentCount).toBe(10);
    expect(result.averageRate).toBeCloseTo(0.1);
  });

  it("returns zero stats when no data", async () => {
    const chain = {
      from: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([
        { totalCents: 0, totalLoc: 0, paymentCount: 0 },
      ]),
    };
    vi.mocked(db.select).mockReturnValue(chain as never);

    const result = await getBillingStats();

    expect(result.totalSpent).toBe(0);
    expect(result.totalLoc).toBe(0);
    expect(result.paymentCount).toBe(0);
    expect(result.averageRate).toBe(0.01);
  });

  it("returns default averageRate when totalLoc is 0", async () => {
    const chain = {
      from: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([
        { totalCents: 100, totalLoc: 0, paymentCount: 1 },
      ]),
    };
    vi.mocked(db.select).mockReturnValue(chain as never);

    const result = await getBillingStats();

    expect(result.averageRate).toBe(0.01);
  });

  it("handles null row gracefully", async () => {
    const chain = {
      from: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([undefined]),
    };
    vi.mocked(db.select).mockReturnValue(chain as never);

    const result = await getBillingStats();

    expect(result.totalSpent).toBe(0);
    expect(result.totalLoc).toBe(0);
    expect(result.paymentCount).toBe(0);
  });
});

describe("getBillingHistory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function mockHistoryChain(rows: unknown[]) {
    const chain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockResolvedValue(rows),
    };
    vi.mocked(db.select).mockReturnValue(chain as never);
    return chain;
  }

  it("returns formatted history items", async () => {
    const now = new Date("2026-02-09T12:00:00Z");
    mockHistoryChain([
      {
        id: "p1",
        fixId: "fix-001",
        amountCents: 150,
        method: "stripe",
        status: "completed",
        createdAt: now,
      },
    ]);

    const result = await getBillingHistory();

    expect(result).toHaveLength(1);
    expect(result[0]!.id).toBe("p1");
    expect(result[0]!.amount).toBe(1.5);
    expect(result[0]!.method).toBe("stripe");
    expect(result[0]!.createdAt).toBe("2026-02-09T12:00:00.000Z");
  });

  it("returns empty array when no payments", async () => {
    mockHistoryChain([]);

    const result = await getBillingHistory();

    expect(result).toEqual([]);
  });

  it("defaults method to stripe when null", async () => {
    mockHistoryChain([
      {
        id: "p2",
        fixId: "fix-002",
        amountCents: 100,
        method: null,
        status: "completed",
        createdAt: new Date(),
      },
    ]);

    const result = await getBillingHistory();

    expect(result[0]!.method).toBe("stripe");
  });

  it("defaults amountCents to 0 when null", async () => {
    mockHistoryChain([
      {
        id: "p3",
        fixId: "fix-003",
        amountCents: null,
        method: "crypto",
        status: "pending",
        createdAt: new Date(),
      },
    ]);

    const result = await getBillingHistory();

    expect(result[0]!.amount).toBe(0);
  });

  it("returns empty createdAt when null", async () => {
    mockHistoryChain([
      {
        id: "p4",
        fixId: "fix-004",
        amountCents: 50,
        method: "stripe",
        status: "completed",
        createdAt: null,
      },
    ]);

    const result = await getBillingHistory();

    expect(result[0]!.createdAt).toBe("");
  });

  it("passes days filter option", async () => {
    const chain = mockHistoryChain([]);

    await getBillingHistory({ days: 30 });

    // Verify select was called (conditions are applied internally)
    expect(chain.from).toHaveBeenCalled();
  });

  it("passes method filter option", async () => {
    const chain = mockHistoryChain([]);

    await getBillingHistory({ method: "crypto" });

    expect(chain.from).toHaveBeenCalled();
  });

  it("combines days and method filters", async () => {
    const chain = mockHistoryChain([]);

    await getBillingHistory({ days: 7, method: "stripe" });

    expect(chain.from).toHaveBeenCalled();
  });
});
