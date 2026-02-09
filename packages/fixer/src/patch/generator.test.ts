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
});
