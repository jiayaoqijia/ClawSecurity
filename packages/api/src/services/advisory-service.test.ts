import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("node:crypto", () => ({
  default: {
    randomUUID: vi.fn(() => "A1B2C3D4-fake-uuid"),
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
  advisories: {
    id: "id",
    severity: "severity",
    type: "type",
    source: "source",
    createdAt: "created_at",
    $inferSelect: {},
  },
}));

vi.mock("drizzle-orm", () => ({
  eq: vi.fn((_col: unknown, val: unknown) => ({ _type: "eq", val })),
  desc: vi.fn((col: unknown) => ({ _type: "desc", col })),
  and: vi.fn((...args: unknown[]) => ({ _type: "and", args })),
}));

const { db } = await import("../db/index.js");

const {
  getAdvisories,
  getAdvisory,
  createAdvisory,
  getAdvisoryFeed,
  pollNvdAdvisories,
  mapNvdSeverity,
  generateClawId,
  NVD_KEYWORDS,
} = await import("./advisory-service.js");

const mockAdvisoryRow = {
  id: "CVE-2026-12345",
  severity: "high",
  type: "cve",
  title: "CVE-2026-12345: Test vulnerability",
  description: "A test vulnerability description",
  cvssScore: 88,
  nvdUrl: "https://nvd.nist.gov/vuln/detail/CVE-2026-12345",
  affectedSkills: ["code-review"],
  action: "Review and patch affected components",
  source: "nvd",
  createdAt: new Date("2026-01-15"),
  updatedAt: new Date("2026-01-15"),
};

const mockCommunityRow = {
  id: "CLAW-2026-A1B2C3D4",
  severity: "medium",
  type: "prompt_injection",
  title: "Prompt injection in skill loader",
  description: "A prompt injection vulnerability",
  cvssScore: null,
  nvdUrl: null,
  affectedSkills: ["skill-loader", "code-gen"],
  action: "Update skill loader to v2.1",
  source: "community",
  createdAt: new Date("2026-01-16"),
  updatedAt: new Date("2026-01-16"),
};

function mockSelectChain(result: unknown[]) {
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

function mockInsertChain(result: unknown[]) {
  const chain = {
    values: vi.fn().mockReturnThis(),
    returning: vi.fn().mockResolvedValue(result),
  };
  vi.mocked(db.insert).mockReturnValue(chain as never);
  return chain;
}

describe("advisory-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("mapNvdSeverity", () => {
    it("maps CRITICAL to critical", () => {
      expect(mapNvdSeverity("CRITICAL")).toBe("critical");
    });

    it("maps HIGH to high", () => {
      expect(mapNvdSeverity("HIGH")).toBe("high");
    });

    it("maps MEDIUM to medium", () => {
      expect(mapNvdSeverity("MEDIUM")).toBe("medium");
    });

    it("maps LOW to low", () => {
      expect(mapNvdSeverity("LOW")).toBe("low");
    });

    it("maps unknown severity to low", () => {
      expect(mapNvdSeverity("UNKNOWN")).toBe("low");
    });
  });

  describe("generateClawId", () => {
    it("generates ID in CLAW-YEAR-XXXX format", () => {
      const id = generateClawId();
      expect(id).toMatch(/^CLAW-\d{4}-[A-F0-9]{8}$/);
    });

    it("uses the current year", () => {
      const id = generateClawId();
      const year = new Date().getFullYear();
      expect(id).toContain(`CLAW-${year}-`);
    });
  });

  describe("NVD_KEYWORDS", () => {
    it("contains expected keywords", () => {
      expect(NVD_KEYWORDS).toContain("openclaw");
      expect(NVD_KEYWORDS).toContain("prompt injection");
      expect(NVD_KEYWORDS).toContain("agent security");
      expect(NVD_KEYWORDS.length).toBeGreaterThanOrEqual(5);
    });
  });

  describe("getAdvisories", () => {
    it("returns advisories list without filters", async () => {
      mockSelectChain([mockAdvisoryRow]);

      const result = await getAdvisories();

      expect(result.advisories).toHaveLength(1);
      expect(result.advisories[0]!.id).toBe("CVE-2026-12345");
      expect(result.advisories[0]!.severity).toBe("high");
    });

    it("returns empty list when no advisories", async () => {
      mockSelectChain([]);

      const result = await getAdvisories();

      expect(result.advisories).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it("passes severity filter", async () => {
      const chain = mockSelectChain([mockAdvisoryRow]);

      await getAdvisories({ severity: "high" });

      expect(db.select).toHaveBeenCalled();
      expect(chain.where).toHaveBeenCalled();
    });

    it("passes type filter", async () => {
      const chain = mockSelectChain([mockCommunityRow]);

      await getAdvisories({ type: "prompt_injection" });

      expect(db.select).toHaveBeenCalled();
      expect(chain.where).toHaveBeenCalled();
    });

    it("passes both severity and type filters", async () => {
      const chain = mockSelectChain([]);

      await getAdvisories({ severity: "high", type: "cve" });

      expect(db.select).toHaveBeenCalled();
      expect(chain.where).toHaveBeenCalled();
    });

    it("applies limit and offset", async () => {
      const chain = mockSelectChain([mockAdvisoryRow]);

      await getAdvisories({ limit: 10, offset: 5 });

      expect(chain.limit).toHaveBeenCalledWith(10);
    });
  });

  describe("getAdvisory", () => {
    it("returns an advisory by ID", async () => {
      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([mockAdvisoryRow]),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      const advisory = await getAdvisory("CVE-2026-12345");

      expect(advisory).not.toBeNull();
      expect(advisory!.id).toBe("CVE-2026-12345");
      expect(advisory!.type).toBe("cve");
      expect(advisory!.cvssScore).toBe(88);
    });

    it("returns null when not found", async () => {
      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([]),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      const advisory = await getAdvisory("CVE-nonexistent");

      expect(advisory).toBeNull();
    });

    it("handles advisory with null optional fields", async () => {
      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([mockCommunityRow]),
      };
      vi.mocked(db.select).mockReturnValue(chain as never);

      const advisory = await getAdvisory("CLAW-2026-A1B2C3D4");

      expect(advisory).not.toBeNull();
      expect(advisory!.cvssScore).toBeNull();
      expect(advisory!.nvdUrl).toBeNull();
    });
  });

  describe("createAdvisory", () => {
    it("creates an advisory with community source", async () => {
      mockInsertChain([mockCommunityRow]);

      const advisory = await createAdvisory({
        severity: "medium",
        type: "prompt_injection",
        title: "Prompt injection in skill loader",
        description: "A prompt injection vulnerability",
        affectedSkills: ["skill-loader", "code-gen"],
        action: "Update skill loader to v2.1",
      });

      expect(advisory.id).toBe("CLAW-2026-A1B2C3D4");
      expect(advisory.severity).toBe("medium");
      expect(advisory.type).toBe("prompt_injection");
      expect(db.insert).toHaveBeenCalled();
    });

    it("creates an advisory with nvdUrl and extracts CVE ID", async () => {
      const rowWithCve = {
        ...mockAdvisoryRow,
        id: "CVE-2026-99999",
        title: "CVE-2026-99999: Remote code execution",
      };
      mockInsertChain([rowWithCve]);

      const advisory = await createAdvisory({
        severity: "critical",
        type: "cve",
        title: "CVE-2026-99999: Remote code execution",
        description: "RCE vulnerability",
        cvssScore: 9.8,
        nvdUrl: "https://nvd.nist.gov/vuln/detail/CVE-2026-99999",
        action: "Patch immediately",
        source: "nvd",
      });

      expect(advisory.id).toBe("CVE-2026-99999");
      expect(db.insert).toHaveBeenCalled();
    });

    it("throws when insert returns no rows", async () => {
      mockInsertChain([]);

      await expect(
        createAdvisory({
          severity: "low",
          type: "vulnerable_skill",
          title: "Test",
          description: "Desc",
          action: "Fix it",
        }),
      ).rejects.toThrow("Failed to create advisory");
    });

    it("defaults source to community", async () => {
      const insertChain = mockInsertChain([mockCommunityRow]);

      await createAdvisory({
        severity: "medium",
        type: "tampering_attempt",
        title: "Tampering detected",
        description: "Desc",
        action: "Investigate",
      });

      expect(insertChain.values).toHaveBeenCalledWith(
        expect.objectContaining({ source: "community" }),
      );
    });
  });

  describe("getAdvisoryFeed", () => {
    it("returns feed entries in public format", async () => {
      mockSelectChain([mockAdvisoryRow, mockCommunityRow]);

      const feed = await getAdvisoryFeed();

      expect(feed).toHaveLength(2);
      expect(feed[0]!.id).toBe("CVE-2026-12345");
      expect(feed[0]!.cvss_score).toBe(88);
      expect(feed[0]!.nvd_url).toBe("https://nvd.nist.gov/vuln/detail/CVE-2026-12345");
      expect(feed[1]!.cvss_score).toBeNull();
    });

    it("returns empty feed when no advisories", async () => {
      mockSelectChain([]);

      const feed = await getAdvisoryFeed();

      expect(feed).toHaveLength(0);
    });

    it("feed entries have correct shape", async () => {
      mockSelectChain([mockAdvisoryRow]);

      const feed = await getAdvisoryFeed();

      expect(feed[0]).toHaveProperty("id");
      expect(feed[0]).toHaveProperty("severity");
      expect(feed[0]).toHaveProperty("type");
      expect(feed[0]).toHaveProperty("title");
      expect(feed[0]).toHaveProperty("cvss_score");
      expect(feed[0]).toHaveProperty("nvd_url");
      expect(feed[0]).toHaveProperty("action");
      // Feed entries should NOT have description or affectedSkills
      expect(feed[0]).not.toHaveProperty("description");
      expect(feed[0]).not.toHaveProperty("affectedSkills");
    });
  });

  describe("pollNvdAdvisories", () => {
    it("polls NVD and creates advisories from results", async () => {
      const mockNvdResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({
          vulnerabilities: [
            {
              cve: {
                id: "CVE-2026-55555",
                descriptions: [{ lang: "en", value: "Test NVD vulnerability" }],
                metrics: {
                  cvssMetricV31: [
                    { cvssData: { baseScore: 7.5, baseSeverity: "HIGH" } },
                  ],
                },
              },
            },
          ],
          totalResults: 1,
        }),
      };

      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(mockNvdResponse));

      // First call for existence check (getAdvisory), then insert
      const selectChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([]),
      };
      vi.mocked(db.select).mockReturnValue(selectChain as never);

      const newRow = {
        ...mockAdvisoryRow,
        id: "CVE-2026-55555",
        title: "CVE-2026-55555: Test NVD vulnerability",
        cvssScore: 75,
        severity: "high",
      };
      mockInsertChain([newRow]);

      const created = await pollNvdAdvisories();

      expect(created.length).toBeGreaterThanOrEqual(1);
      expect(created[0]!.id).toBe("CVE-2026-55555");
      vi.unstubAllGlobals();
    });

    it("skips existing CVEs", async () => {
      const mockNvdResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({
          vulnerabilities: [
            {
              cve: {
                id: "CVE-2026-12345",
                descriptions: [{ lang: "en", value: "Already exists" }],
                metrics: {
                  cvssMetricV31: [
                    { cvssData: { baseScore: 8.8, baseSeverity: "HIGH" } },
                  ],
                },
              },
            },
          ],
          totalResults: 1,
        }),
      };

      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(mockNvdResponse));

      // Simulate existing advisory found
      const selectChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([mockAdvisoryRow]),
      };
      vi.mocked(db.select).mockReturnValue(selectChain as never);

      const created = await pollNvdAdvisories();

      expect(created).toHaveLength(0);
      expect(db.insert).not.toHaveBeenCalled();
      vi.unstubAllGlobals();
    });

    it("handles NVD API failure gracefully", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));

      const created = await pollNvdAdvisories();

      expect(created).toHaveLength(0);
      vi.unstubAllGlobals();
    });

    it("handles network error gracefully", async () => {
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Network error")));

      const created = await pollNvdAdvisories();

      expect(created).toHaveLength(0);
      vi.unstubAllGlobals();
    });

    it("handles CVE without CVSS metrics", async () => {
      const mockNvdResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({
          vulnerabilities: [
            {
              cve: {
                id: "CVE-2026-77777",
                descriptions: [{ lang: "en", value: "No metrics CVE" }],
                metrics: {},
              },
            },
          ],
          totalResults: 1,
        }),
      };

      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(mockNvdResponse));

      const selectChain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([]),
      };
      vi.mocked(db.select).mockReturnValue(selectChain as never);

      const newRow = {
        ...mockAdvisoryRow,
        id: "CVE-2026-77777",
        title: "CVE-2026-77777: No metrics CVE",
        cvssScore: null,
        severity: "low",
      };
      mockInsertChain([newRow]);

      const created = await pollNvdAdvisories();

      expect(created.length).toBeGreaterThanOrEqual(1);
      vi.unstubAllGlobals();
    });
  });
});
