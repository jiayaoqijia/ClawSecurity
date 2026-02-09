import { describe, expect, it } from "vitest";
import { SEVERITY_ORDER, compareSeverity } from "./severity.js";

describe("SEVERITY_ORDER", () => {
  it("has correct ordering values", () => {
    expect(SEVERITY_ORDER.critical).toBeGreaterThan(SEVERITY_ORDER.high);
    expect(SEVERITY_ORDER.high).toBeGreaterThan(SEVERITY_ORDER.medium);
    expect(SEVERITY_ORDER.medium).toBeGreaterThan(SEVERITY_ORDER.low);
  });
});

describe("compareSeverity", () => {
  it("returns positive when a is more severe than b", () => {
    expect(compareSeverity("critical", "low")).toBeGreaterThan(0);
    expect(compareSeverity("high", "medium")).toBeGreaterThan(0);
  });

  it("returns negative when a is less severe than b", () => {
    expect(compareSeverity("low", "critical")).toBeLessThan(0);
    expect(compareSeverity("medium", "high")).toBeLessThan(0);
  });

  it("returns 0 for equal severities", () => {
    expect(compareSeverity("critical", "critical")).toBe(0);
    expect(compareSeverity("low", "low")).toBe(0);
  });

  it("sorts an array correctly (most severe first)", () => {
    const levels = ["low", "critical", "medium", "high"] as const;
    const sorted = [...levels].sort((a, b) => compareSeverity(b, a));
    expect(sorted).toEqual(["critical", "high", "medium", "low"]);
  });

  it("sorts ascending (least severe first)", () => {
    const levels = ["high", "low", "critical", "medium"] as const;
    const sorted = [...levels].sort((a, b) => compareSeverity(a, b));
    expect(sorted).toEqual(["low", "medium", "high", "critical"]);
  });

  it("handles all pairwise combinations", () => {
    const levels = ["critical", "high", "medium", "low"] as const;
    for (const a of levels) {
      for (const b of levels) {
        const result = compareSeverity(a, b);
        if (a === b) {
          expect(result).toBe(0);
        } else if (SEVERITY_ORDER[a] > SEVERITY_ORDER[b]) {
          expect(result).toBeGreaterThan(0);
        } else {
          expect(result).toBeLessThan(0);
        }
      }
    }
  });

  it("returns consistent sign for transitive comparisons (a > b > c implies a > c)", () => {
    expect(compareSeverity("critical", "high")).toBeGreaterThan(0);
    expect(compareSeverity("high", "medium")).toBeGreaterThan(0);
    expect(compareSeverity("critical", "medium")).toBeGreaterThan(0);
  });

  it("is antisymmetric (compare(a,b) = -compare(b,a))", () => {
    expect(compareSeverity("critical", "low")).toBe(
      -compareSeverity("low", "critical"),
    );
    expect(compareSeverity("high", "medium")).toBe(
      -compareSeverity("medium", "high"),
    );
  });
});

describe("SEVERITY_ORDER (extended)", () => {
  it("contains exactly 4 severity levels", () => {
    expect(Object.keys(SEVERITY_ORDER)).toHaveLength(4);
  });

  it("all values are positive integers", () => {
    for (const value of Object.values(SEVERITY_ORDER)) {
      expect(value).toBeGreaterThan(0);
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  it("critical has the highest numeric value", () => {
    const maxValue = Math.max(...Object.values(SEVERITY_ORDER));
    expect(SEVERITY_ORDER.critical).toBe(maxValue);
  });

  it("low has the lowest numeric value", () => {
    const minValue = Math.min(...Object.values(SEVERITY_ORDER));
    expect(SEVERITY_ORDER.low).toBe(minValue);
  });
});
