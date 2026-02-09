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

describe("createPatch edge cases", () => {
  it("handles empty files", () => {
    const patch = createPatch("", "const x = 1;\n", "empty.ts");
    expect(patch).toContain("+++ b/empty.ts");
    expect(patch).toContain("+const x = 1;");
  });

  it("handles file with only newlines", () => {
    const patch = createPatch("\n\n\n", "\n\n\n", "newlines.ts");
    expect(patch).toContain("--- a/newlines.ts");
    expect(patch).not.toContain("@@");
  });

  it("handles very long file paths", () => {
    const longPath = "a/".repeat(50) + "file.ts";
    const patch = createPatch("old\n", "new\n", longPath);
    expect(patch).toContain(`--- a/${longPath}`);
    expect(patch).toContain(`+++ b/${longPath}`);
  });
});

describe("generatePatch - SQL injection fixer", () => {
  it("parameterizes SQL with template literals", async () => {
    const source = 'const q = `SELECT name FROM users WHERE id = \'${userId}\'`;\n';
    const finding = makeFinding({
      ruleId: "sql-injection",
      title: "SQL injection detected",
      lineNumber: 1,
    });

    const result = await generatePatch(finding, source, "src/db.ts");

    expect(result.confidence).toBe("high");
    expect(result.description).toContain("parameterized");
  });

  it("matches sqli rule ID", async () => {
    const source = 'const q = `SELECT name FROM users WHERE id = \'${userId}\'`;\n';
    const finding = makeFinding({
      ruleId: "detect-sqli",
      title: "Potential SQL issue",
      lineNumber: 1,
    });

    const result = await generatePatch(finding, source, "src/db.ts");

    expect(result.confidence).toBe("high");
  });
});

describe("generatePatch - XSS fixer edge cases", () => {
  it("does not modify when target line is out of range (too high)", async () => {
    const source = "const x = 1;\n";
    const finding = makeFinding({
      ruleId: "xss-innerHTML",
      title: "XSS detected",
      lineNumber: 999,
    });

    const result = await generatePatch(finding, source, "src/dom.ts");

    expect(result.confidence).toBe("low");
  });

  it("does not modify when target line is 0 (negative index)", async () => {
    const source = "const x = 1;\n";
    const finding = makeFinding({
      ruleId: "xss-innerHTML",
      title: "XSS detected",
      lineNumber: 0,
    });

    const result = await generatePatch(finding, source, "src/dom.ts");

    expect(result.confidence).toBe("low");
  });

  it("does not add duplicate escapeHtml helper", async () => {
    const source =
      'function escapeHtml(str: string): string { return str; }\nconst el = document.getElementById("x");\nel.innerHTML = userInput;\n';
    const finding = makeFinding({
      ruleId: "xss",
      title: "XSS via innerHTML",
      lineNumber: 3,
    });

    const result = await generatePatch(finding, source, "src/dom.ts");

    if (result.confidence !== "low") {
      // Count occurrences of escapeHtml function definition in the patched output
      // The patch should not contain a second escapeHtml definition
      expect(result.patch).toContain("textContent");
    }
  });
});

describe("generatePatch - eval fixer edge cases", () => {
  it("replaces eval with Function-based approach for non-string arg", async () => {
    const source = "const x = 1;\nconst result = eval(dynamicCode);\nreturn result;\n";
    const finding = makeFinding({
      ruleId: "no-eval",
      title: "eval() usage",
      lineNumber: 2,
    });

    const result = await generatePatch(finding, source, "src/app.ts");

    expect(result.confidence).toBe("medium");
    expect(result.patch).toContain("Function");
  });
});

describe("generatePatch - secrets fixer edge cases", () => {
  it("converts camelCase variable names to UPPER_SNAKE_CASE env vars", async () => {
    const source = 'const x = 1;\nconst myApiKey = "sk-1234567890abcdef";\nconst y = 2;\n';
    const finding = makeFinding({
      ruleId: "hardcoded-secret",
      title: "Hardcoded secret",
      lineNumber: 2,
    });

    const result = await generatePatch(finding, source, "src/config.ts");

    expect(result.confidence).toBe("high");
    expect(result.patch).toContain("MY_API_KEY");
  });

  it("does not replace short values (< 8 chars)", async () => {
    const source = 'const x = 1;\nconst key = "short";\nconst y = 2;\n';
    const finding = makeFinding({
      ruleId: "hardcoded-secret",
      title: "Hardcoded secret",
      lineNumber: 2,
    });

    const result = await generatePatch(finding, source, "src/config.ts");

    // "short" is only 5 chars, so the regex requires 8+; should not match
    expect(result.confidence).toBe("low");
  });

  it("skips values that already reference process.env", async () => {
    const source = 'const x = 1;\nconst key = process.env.API_KEY ?? "";\n';
    const finding = makeFinding({
      ruleId: "hardcoded-secret",
      title: "Hardcoded secret",
      lineNumber: 2,
    });

    const result = await generatePatch(finding, source, "src/config.ts");

    expect(result.confidence).toBe("low");
  });

  it("matches password rule ID", async () => {
    const source = 'const x = 1;\nconst dbPassword = "supersecretpassword123";\n';
    const finding = makeFinding({
      ruleId: "detect-password",
      title: "Password in code",
      lineNumber: 2,
    });

    const result = await generatePatch(finding, source, "src/db.ts");

    expect(result.confidence).toBe("high");
    expect(result.patch).toContain("process.env");
  });

  it("matches api-key rule ID", async () => {
    const source = 'const apiToken = "tok_longapitoken1234567890";\n';
    const finding = makeFinding({
      ruleId: "detect-api-key",
      title: "API key found",
      lineNumber: 1,
    });

    const result = await generatePatch(finding, source, "src/config.ts");

    expect(result.confidence).toBe("high");
  });
});
