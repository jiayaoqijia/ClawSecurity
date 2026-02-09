import { describe, it, expect } from "vitest";
import {
  getAllSeedData,
  getSeedUsers,
  getSeedScans,
  getSeedFindings,
  getSeedFixes,
  seedDatabase,
} from "./seed.js";

describe("seed data", () => {
  it("returns valid seed data with correct counts", () => {
    const data = getAllSeedData();

    expect(data.users).toHaveLength(2);
    expect(data.scans).toHaveLength(3);
    expect(data.findings).toHaveLength(8);
    expect(data.fixes).toHaveLength(2);
    expect(data.githubIntegrations).toHaveLength(2);
    expect(data.schedules).toHaveLength(2);
    expect(data.notificationPreferences).toHaveLength(2);
  });

  it("users have required fields", () => {
    const users = getSeedUsers();
    for (const user of users) {
      expect(user.id).toBeTruthy();
      expect(user.email).toMatch(/@clawsec\.dev$/);
      expect(user.passwordHash).toBeTruthy();
      expect(user.name).toBeTruthy();
      expect(["admin", "user"]).toContain(user.role);
    }
  });

  it("findings span all severity levels", () => {
    const findings = getSeedFindings();
    const severities = new Set(findings.map((f) => f.severity));
    expect(severities).toContain("critical");
    expect(severities).toContain("high");
    expect(severities).toContain("medium");
    expect(severities).toContain("low");
  });

  it("fixes reference valid finding IDs", () => {
    const findings = getSeedFindings();
    const findingIds = new Set(findings.map((f) => f.id));
    const fixes = getSeedFixes();
    for (const fix of fixes) {
      expect(findingIds.has(fix.findingId)).toBe(true);
    }
  });

  it("findings reference valid scan IDs", () => {
    const scans = getSeedScans();
    const scanIds = new Set(scans.map((s) => s.id));
    const findings = getSeedFindings();
    for (const finding of findings) {
      expect(scanIds.has(finding.scanId)).toBe(true);
    }
  });

  it("calling getAllSeedData twice returns identical data", () => {
    const first = getAllSeedData();
    const second = getAllSeedData();

    expect(first.users).toEqual(second.users);
    expect(first.scans.map((s) => s.id)).toEqual(second.scans.map((s) => s.id));
    expect(first.findings).toEqual(second.findings);
    expect(first.fixes).toEqual(second.fixes);
  });

  it("seedDatabase throws for invalid db instance", async () => {
    const badDb = { noExecute: true };
    await expect(seedDatabase(badDb)).rejects.toThrow("execute");
  });
});
