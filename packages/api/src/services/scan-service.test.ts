import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock drizzle-orm
vi.mock("drizzle-orm", () => ({
  eq: vi.fn((...args: unknown[]) => args),
  sql: vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => ({
    strings,
    values,
  })),
}));

// Mock DB
vi.mock("../db/index.js", () => ({
  db: {
    insert: vi.fn(),
    select: vi.fn(),
  },
}));

// Mock schema
vi.mock("../db/schema.js", () => ({
  scans: { id: "scans.id", repoUrl: "scans.repoUrl", status: "scans.status", createdAt: "scans.createdAt" },
  findings: { scanId: "findings.scanId", id: "findings.id", severity: "findings.severity" },
}));

// Mock scan queue
vi.mock("../queue/scan-queue.js", () => ({
  enqueueScan: vi.fn(),
}));

const { db } = await import("../db/index.js");
const { enqueueScan } = await import("../queue/scan-queue.js");
const { createScan, getScan, getScanFindings } = await import(
  "./scan-service.js"
);

describe("createScan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a scan record and enqueues it", async () => {
    const insertChain = {
      values: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([
        { id: "scan-001", status: "queued", repoUrl: "https://github.com/test/repo" },
      ]),
    };
    vi.mocked(db.insert).mockReturnValue(insertChain as never);

    const result = await createScan("https://github.com/test/repo");

    expect(result.id).toBe("scan-001");
    expect(result.status).toBe("queued");
    expect(result.repoUrl).toBe("https://github.com/test/repo");
    expect(enqueueScan).toHaveBeenCalledWith("scan-001", "https://github.com/test/repo");
  });

  it("throws when insert returns empty", async () => {
    const insertChain = {
      values: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([]),
    };
    vi.mocked(db.insert).mockReturnValue(insertChain as never);

    await expect(createScan("https://github.com/test/repo")).rejects.toThrow(
      "Failed to create scan",
    );
  });
});

describe("getScan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns scan with findings count", async () => {
    let selectCallCount = 0;
    vi.mocked(db.select).mockImplementation(() => {
      selectCallCount++;
      if (selectCallCount === 1) {
        return {
          from: vi.fn().mockReturnThis(),
          where: vi.fn().mockResolvedValue([
            {
              id: "scan-001",
              repoUrl: "https://github.com/test/repo",
              status: "completed",
              createdAt: new Date("2026-02-09T00:00:00Z"),
            },
          ]),
        } as never;
      }
      return {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([{ count: 5 }]),
      } as never;
    });

    const result = await getScan("scan-001");

    expect(result).not.toBeNull();
    expect(result!.id).toBe("scan-001");
    expect(result!.findingsCount).toBe(5);
    expect(result!.status).toBe("completed");
  });

  it("returns null when scan not found", async () => {
    vi.mocked(db.select).mockImplementation(() => ({
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([]),
    } as never));

    const result = await getScan("nonexistent");

    expect(result).toBeNull();
  });

  it("returns 0 findings count when count row is undefined", async () => {
    let selectCallCount = 0;
    vi.mocked(db.select).mockImplementation(() => {
      selectCallCount++;
      if (selectCallCount === 1) {
        return {
          from: vi.fn().mockReturnThis(),
          where: vi.fn().mockResolvedValue([
            {
              id: "scan-002",
              repoUrl: "https://github.com/test",
              status: "queued",
              createdAt: null,
            },
          ]),
        } as never;
      }
      return {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([undefined]),
      } as never;
    });

    const result = await getScan("scan-002");

    expect(result!.findingsCount).toBe(0);
    expect(result!.createdAt).toBe("");
  });
});

describe("getScanFindings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns findings for a scan", async () => {
    const findings = [
      { id: "f1", ruleId: "xss", severity: "high" },
      { id: "f2", ruleId: "sqli", severity: "critical" },
    ];
    const chain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      offset: vi.fn().mockResolvedValue(findings),
    };
    vi.mocked(db.select).mockReturnValue(chain as never);

    const result = await getScanFindings("scan-001", {});

    expect(result).toEqual(findings);
  });

  it("uses default limit of 50 and offset of 0", async () => {
    const chain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      offset: vi.fn().mockResolvedValue([]),
    };
    vi.mocked(db.select).mockReturnValue(chain as never);

    await getScanFindings("scan-001", {});

    expect(chain.limit).toHaveBeenCalledWith(50);
    expect(chain.offset).toHaveBeenCalledWith(0);
  });

  it("applies custom limit and offset", async () => {
    const chain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      offset: vi.fn().mockResolvedValue([]),
    };
    vi.mocked(db.select).mockReturnValue(chain as never);

    await getScanFindings("scan-001", { limit: 10, offset: 20 });

    expect(chain.limit).toHaveBeenCalledWith(10);
    expect(chain.offset).toHaveBeenCalledWith(20);
  });

  it("throws for invalid severity level", async () => {
    await expect(
      getScanFindings("scan-001", { severity: "invalid" }),
    ).rejects.toThrow("Invalid severity level");
  });

  it("accepts valid severity levels", async () => {
    const chain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      offset: vi.fn().mockResolvedValue([]),
    };
    vi.mocked(db.select).mockReturnValue(chain as never);

    for (const severity of ["critical", "high", "medium", "low"]) {
      await expect(
        getScanFindings("scan-001", { severity }),
      ).resolves.toBeDefined();
    }
  });
});
