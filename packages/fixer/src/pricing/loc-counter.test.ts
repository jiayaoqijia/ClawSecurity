import { describe, it, expect } from "vitest";
import { calculatePrice, quoteFromDiff, countMeaningfulLoc } from "./loc-counter.js";

describe("countMeaningfulLoc", () => {
  it("counts added lines in a normal diff", () => {
    const diff = [
      "--- a/file.ts",
      "+++ b/file.ts",
      "@@ -1,3 +1,5 @@",
      " const a = 1;",
      "-const b = 2;",
      "+const b = 3;",
      "+const c = 4;",
      " const d = 5;",
    ].join("\n");

    expect(countMeaningfulLoc(diff)).toBe(2);
  });

  it("skips blank added lines", () => {
    const diff = [
      "+++ b/file.ts",
      "+const a = 1;",
      "+",
      "+const b = 2;",
    ].join("\n");

    expect(countMeaningfulLoc(diff)).toBe(2);
  });

  it("skips comment-only added lines", () => {
    const diff = [
      "+++ b/file.ts",
      "+// This is a comment",
      "+/* Block comment */",
      "+ * continuation",
      "+const a = 1;",
    ].join("\n");

    expect(countMeaningfulLoc(diff)).toBe(1);
  });

  it("skips import statements", () => {
    const diff = [
      "+++ b/file.ts",
      '+import { foo } from "bar";',
      "+const a = foo();",
    ].join("\n");

    expect(countMeaningfulLoc(diff)).toBe(1);
  });

  it("skips hash comments (Python)", () => {
    const diff = [
      "+++ b/file.py",
      "+# Python comment",
      "+x = 42",
    ].join("\n");

    expect(countMeaningfulLoc(diff)).toBe(1);
  });

  it("handles mixed meaningful and skippable lines", () => {
    const diff = [
      "--- a/app.ts",
      "+++ b/app.ts",
      "@@ -1,2 +1,8 @@",
      "+// header comment",
      '+import { x } from "y";',
      "+",
      "+const val = sanitize(input);",
      "+const result = query(val);",
      "+/* end */",
      "+ * star line",
      "+return result;",
    ].join("\n");

    // Only val, result, return are meaningful
    expect(countMeaningfulLoc(diff)).toBe(3);
  });

  it("returns 0 for empty diff", () => {
    expect(countMeaningfulLoc("")).toBe(0);
  });

  it("returns 0 for diff with only removals", () => {
    const diff = [
      "--- a/file.ts",
      "+++ b/file.ts",
      "@@ -1,3 +1,1 @@",
      "-const a = 1;",
      "-const b = 2;",
      " const c = 3;",
    ].join("\n");

    expect(countMeaningfulLoc(diff)).toBe(0);
  });
});

describe("calculatePrice", () => {
  it("calculates price at default rate (1 cent/LOC)", () => {
    const quote = calculatePrice(10);
    expect(quote.locCount).toBe(10);
    expect(quote.priceCents).toBe(10);
    expect(quote.currency).toBe("usd");
  });

  it("calculates price at custom rate", () => {
    const quote = calculatePrice(50, 2);
    expect(quote.priceCents).toBe(100);
  });

  it("returns 0 for 0 LOC", () => {
    const quote = calculatePrice(0);
    expect(quote.priceCents).toBe(0);
  });
});

describe("quoteFromDiff", () => {
  it("creates a quote from a unified diff", () => {
    const diff = [
      "+++ b/file.ts",
      "+const a = sanitize(input);",
      "+const b = query(a);",
    ].join("\n");

    const quote = quoteFromDiff(diff);
    expect(quote.locCount).toBe(2);
    expect(quote.priceCents).toBe(2);
  });
});
