import { describe, it, expect } from "vitest";
import { redactPatch } from "./redactor.js";

describe("redactPatch", () => {
  it("preserves file headers", () => {
    const patch = [
      "--- a/src/app.ts",
      "+++ b/src/app.ts",
      "@@ -1,3 +1,3 @@",
      " const x = 1;",
      "-const y = eval(input);",
      "+const y = JSON.parse(input);",
    ].join("\n");

    const redacted = redactPatch(patch);
    const lines = redacted.split("\n");

    expect(lines[0]).toBe("--- a/src/app.ts");
    expect(lines[1]).toBe("+++ b/src/app.ts");
  });

  it("preserves hunk headers", () => {
    const patch = [
      "--- a/file.ts",
      "+++ b/file.ts",
      "@@ -1,3 +1,3 @@",
      " context",
      "-old",
      "+new",
    ].join("\n");

    const redacted = redactPatch(patch);
    expect(redacted).toContain("@@ -1,3 +1,3 @@");
  });

  it("preserves context lines", () => {
    const patch = [
      "--- a/file.ts",
      "+++ b/file.ts",
      "@@ -1,5 +1,5 @@",
      " const a = 1;",
      " const b = 2;",
      "-const c = eval(x);",
      "+const c = JSON.parse(x);",
      " const d = 4;",
    ].join("\n");

    const redacted = redactPatch(patch);
    expect(redacted).toContain(" const a = 1;");
    expect(redacted).toContain(" const b = 2;");
    expect(redacted).toContain(" const d = 4;");
  });

  it("preserves removed lines (shows what is wrong)", () => {
    const patch = [
      "--- a/file.ts",
      "+++ b/file.ts",
      "@@ -1,3 +1,3 @@",
      " context",
      "-const secret = \"abc123def456\";",
      "+const secret = process.env.SECRET ?? \"\";",
    ].join("\n");

    const redacted = redactPatch(patch);
    expect(redacted).toContain("-const secret = \"abc123def456\";");
  });

  it("replaces added lines with redaction placeholder", () => {
    const patch = [
      "--- a/file.ts",
      "+++ b/file.ts",
      "@@ -1,3 +1,4 @@",
      " context",
      "-old line",
      "+new line 1",
      "+new line 2",
    ].join("\n");

    const redacted = redactPatch(patch);
    const lines = redacted.split("\n");
    const addedLines = lines.filter((l) => l.startsWith("+") && !l.startsWith("+++"));

    expect(addedLines).toHaveLength(2);
    for (const line of addedLines) {
      expect(line).toBe("+  // [Fix available - pay to unlock]");
    }
  });

  it("handles patch with multiple hunks", () => {
    const patch = [
      "--- a/file.ts",
      "+++ b/file.ts",
      "@@ -1,3 +1,3 @@",
      " line1",
      "-bad1",
      "+fix1",
      "@@ -10,3 +10,3 @@",
      " line10",
      "-bad2",
      "+fix2",
    ].join("\n");

    const redacted = redactPatch(patch);
    const hunkHeaders = redacted.split("\n").filter((l) => l.startsWith("@@"));
    expect(hunkHeaders).toHaveLength(2);

    const removals = redacted.split("\n").filter((l) => l.startsWith("-") && !l.startsWith("---"));
    expect(removals).toHaveLength(2);
    expect(removals[0]).toBe("-bad1");
    expect(removals[1]).toBe("-bad2");
  });

  it("handles empty patch", () => {
    expect(redactPatch("")).toBe("");
  });
});
