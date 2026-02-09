import { describe, it, expect } from "vitest";
import { createPatch, generatePatch } from "./generator.js";
import type { Finding } from "@clawsec/shared";

function makeFinding(overrides: Partial<Finding> = {}): Finding {
  return {
    id: "test-1",
    scanId: "scan-1",
    engine: "semgrep",
    ruleId: "test-rule",
    severity: "high",
    filePath: "src/app.ts",
    lineNumber: 2,
    title: "Test finding",
    description: "Test description",
    fixAvailable: true,
    estimatedLoc: 1,
    ...overrides,
  };
}

describe("createPatch", () => {
  it("creates a unified diff between two versions", () => {
    const original = "const x = 1;\nconst y = 2;\n";
    const fixed = "const x = 1;\nconst y = 3;\n";

    const patch = createPatch(original, fixed, "src/file.ts");

    expect(patch).toContain("--- a/src/file.ts");
    expect(patch).toContain("+++ b/src/file.ts");
    expect(patch).toContain("-const y = 2;");
    expect(patch).toContain("+const y = 3;");
  });

  it("returns empty diff for identical files", () => {
    const code = "const x = 1;\n";
    const patch = createPatch(code, code, "src/file.ts");

    // Should have headers but no hunks
    expect(patch).toContain("--- a/src/file.ts");
    expect(patch).not.toContain("@@");
  });

  it("handles multi-line changes", () => {
    const original = "line1\nline2\nline3\nline4\n";
    const fixed = "line1\nchanged2\nchanged3\nline4\n";

    const patch = createPatch(original, fixed, "test.ts");

    expect(patch).toContain("-line2");
    expect(patch).toContain("-line3");
    expect(patch).toContain("+changed2");
    expect(patch).toContain("+changed3");
  });
});

describe("generatePatch", () => {
  it("fixes eval() usage with JSON.parse for string literals", async () => {
    const source = 'const x = 1;\nconst data = eval(\'{"key":"val"}\');\nconst y = 2;\n';
    const finding = makeFinding({
      ruleId: "no-eval",
      title: "Use of eval()",
      lineNumber: 2,
    });

    const result = await generatePatch(finding, source, "src/app.ts");

    expect(result.confidence).toBe("medium");
    expect(result.patch).toContain("+");
    expect(result.description).toContain("eval");
  });

  it("fixes hardcoded secrets with env variable references", async () => {
    const source = 'const x = 1;\nconst apiKey = "sk-1234567890abcdef";\nconst y = 2;\n';
    const finding = makeFinding({
      ruleId: "hardcoded-secret",
      title: "Hardcoded secret detected",
      lineNumber: 2,
    });

    const result = await generatePatch(finding, source, "src/config.ts");

    expect(result.confidence).toBe("high");
    expect(result.patch).toContain("process.env");
    expect(result.description).toContain("environment variable");
  });

  it("returns low confidence for unknown rules", async () => {
    const source = "const x = 1;\n";
    const finding = makeFinding({
      ruleId: "unknown-rule-xyz",
      title: "Unknown issue",
    });

    const result = await generatePatch(finding, source, "src/app.ts");

    expect(result.confidence).toBe("low");
    expect(result.description).toContain("No automatic fix");
  });

  it("fixes XSS via innerHTML -> textContent", async () => {
    const source = 'const el = document.getElementById("x");\nel.innerHTML = userInput;\nreturn el;\n';
    const finding = makeFinding({
      ruleId: "xss-innerHTML",
      title: "XSS via innerHTML",
      lineNumber: 2,
    });

    const result = await generatePatch(finding, source, "src/dom.ts");

    expect(result.confidence).toBe("high");
    expect(result.patch).toContain("textContent");
    expect(result.description).toContain("escaping");
  });

  it("fixes SQL injection pattern with parameterized queries", async () => {
    const source = "const x = 1;\nconst q = `SELECT name WHERE id = '${userId}'`;\nreturn q;\n";
    const finding = makeFinding({
      ruleId: "sql-injection",
      title: "SQL injection detected",
      lineNumber: 2,
    });

    const result = await generatePatch(finding, source, "src/db.ts");

    expect(result.confidence).toBe("high");
    expect(result.description).toContain("parameterized");
  });

  it("returns low confidence when eval fixer does not match the line content", async () => {
    const source = "const x = 1;\nconst y = 2;\nconst z = 3;\n";
    const finding = makeFinding({
      ruleId: "no-eval",
      title: "eval() usage",
      lineNumber: 2,
    });

    const result = await generatePatch(finding, source, "src/app.ts");

    expect(result.confidence).toBe("low");
    expect(result.description).toContain("No automatic fix");
  });

  it("handles out-of-bounds lineNumber gracefully for eval fixer", async () => {
    const source = "const x = 1;\n";
    const finding = makeFinding({
      ruleId: "no-eval",
      title: "eval() usage",
      lineNumber: 999,
    });

    const result = await generatePatch(finding, source, "src/app.ts");

    expect(result.confidence).toBe("low");
  });

  it("handles out-of-bounds lineNumber for XSS fixer", async () => {
    const source = "const x = 1;\n";
    const finding = makeFinding({
      ruleId: "xss",
      title: "XSS vulnerability",
      lineNumber: 999,
    });

    const result = await generatePatch(finding, source, "src/app.ts");

    expect(result.confidence).toBe("low");
  });

  it("handles out-of-bounds lineNumber for secrets fixer", async () => {
    const source = "const x = 1;\n";
    const finding = makeFinding({
      ruleId: "hardcoded-secret",
      title: "Hardcoded secret",
      lineNumber: 999,
    });

    const result = await generatePatch(finding, source, "src/app.ts");

    expect(result.confidence).toBe("low");
  });

  it("fixes eval with non-string argument using Function approach", async () => {
    const source = "const x = 1;\nconst result = eval(dynamicExpr);\nreturn result;\n";
    const finding = makeFinding({
      ruleId: "no-eval",
      title: "eval() usage",
      lineNumber: 2,
    });

    const result = await generatePatch(finding, source, "src/app.ts");

    expect(result.confidence).toBe("medium");
    expect(result.patch).toContain("Function");
  });

  it("matches rule by title containing cross-site scripting", async () => {
    const source = 'const el = document.getElementById("x");\nel.innerHTML = userInput;\nreturn el;\n';
    const finding = makeFinding({
      ruleId: "some-other-rule",
      title: "Cross-site scripting vulnerability",
      lineNumber: 2,
    });

    const result = await generatePatch(finding, source, "src/dom.ts");

    expect(result.confidence).toBe("high");
    expect(result.patch).toContain("textContent");
  });

  it("secrets fixer converts camelCase var name to UPPER_SNAKE for env var", async () => {
    const source = 'const x = 1;\nconst myApiSecret = "super-secret-value-12345";\nconst y = 2;\n';
    const finding = makeFinding({
      ruleId: "hardcoded-api-key",
      title: "Hardcoded API key",
      lineNumber: 2,
    });

    const result = await generatePatch(finding, source, "src/config.ts");

    expect(result.confidence).toBe("high");
    expect(result.patch).toContain("MY_API_SECRET");
    expect(result.patch).toContain("process.env");
  });
});
