import { createTwoFilesPatch } from "diff";
import type { Finding } from "@clawsec/shared";

export interface PatchResult {
  patch: string;
  confidence: "high" | "medium" | "low";
  description: string;
}

/** Create a unified diff between original and fixed code. */
export function createPatch(
  originalCode: string,
  fixedCode: string,
  filePath: string,
): string {
  return createTwoFilesPatch(
    `a/${filePath}`,
    `b/${filePath}`,
    originalCode,
    fixedCode,
    undefined,
    undefined,
    { context: 3 },
  );
}

/**
 * Generate a security patch for a finding using rule-based fixers.
 *
 * Handles common vulnerability patterns:
 * - SQL injection: parameterized queries
 * - XSS: HTML escaping
 * - eval() usage: safer alternatives
 * - Hardcoded secrets: env variable references
 */
export async function generatePatch(
  finding: Finding,
  sourceCode: string,
  filePath: string,
): Promise<PatchResult> {
  const ruleId = finding.ruleId.toLowerCase();
  const title = finding.title.toLowerCase();

  for (const fixer of FIXERS) {
    if (fixer.matches(ruleId, title)) {
      const fixedCode = fixer.fix(sourceCode, finding);
      if (fixedCode !== sourceCode) {
        return {
          patch: createPatch(sourceCode, fixedCode, filePath),
          confidence: fixer.confidence,
          description: fixer.description,
        };
      }
    }
  }

  return {
    patch: createPatch(sourceCode, sourceCode, filePath),
    confidence: "low",
    description: "No automatic fix available for this finding.",
  };
}

interface Fixer {
  matches: (ruleId: string, title: string) => boolean;
  fix: (source: string, finding: Finding) => string;
  confidence: PatchResult["confidence"];
  description: string;
}

// --- SQL Injection fixer ---

const sqlInjectionFixer: Fixer = {
  matches: (ruleId, title) =>
    ruleId.includes("sql-injection") ||
    ruleId.includes("sqli") ||
    title.includes("sql injection"),
  confidence: "high",
  description: "Replace string-concatenated SQL with parameterized queries.",
  fix(source) {
    // Match patterns like: `SELECT ... WHERE x = '${value}'` or `"... " + value`
    return source.replace(
      /(['"`])SELECT\s+(.*?)\s+WHERE\s+(.*?)\s*=\s*['"`]\s*\$\{(\w+)\}\s*['"`]\1/gi,
      (_match, _q, columns, column, param) =>
        `\`SELECT ${columns} WHERE ${column} = ?\`, [${param}]`,
    );
  },
};

// --- XSS fixer ---

const xssFixer: Fixer = {
  matches: (ruleId, title) =>
    ruleId.includes("xss") ||
    ruleId.includes("cross-site") ||
    title.includes("xss") ||
    title.includes("cross-site scripting"),
  confidence: "high",
  description: "Add HTML escaping to prevent cross-site scripting.",
  fix(source, finding) {
    const lines = source.split("\n");
    const targetLine = finding.lineNumber - 1;

    if (targetLine < 0 || targetLine >= lines.length) return source;

    const line = lines[targetLine]!;

    // Add escapeHtml helper if not already present
    const escapeHelper = [
      "function escapeHtml(str: string): string {",
      '  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");',
      "}",
    ].join("\n");

    const hasEscapeHelper = source.includes("function escapeHtml");

    // Replace innerHTML assignments with escaped versions
    const fixed = line.replace(
      /\.innerHTML\s*=\s*(.+)/,
      ".textContent = $1",
    );

    if (fixed !== line) {
      lines[targetLine] = fixed;
      const result = lines.join("\n");
      return hasEscapeHelper ? result : escapeHelper + "\n\n" + result;
    }

    return source;
  },
};

// --- eval() fixer ---

const evalFixer: Fixer = {
  matches: (ruleId, title) =>
    ruleId.includes("eval") ||
    ruleId.includes("no-eval") ||
    title.includes("eval"),
  confidence: "medium",
  description: "Replace eval() with safer alternatives like JSON.parse.",
  fix(source, finding) {
    const lines = source.split("\n");
    const targetLine = finding.lineNumber - 1;

    if (targetLine < 0 || targetLine >= lines.length) return source;

    const line = lines[targetLine]!;

    // Replace eval(jsonString) -> JSON.parse(jsonString)
    const fixedJson = line.replace(
      /\beval\((\s*['"`].*?['"`]\s*)\)/g,
      "JSON.parse($1)",
    );
    if (fixedJson !== line) {
      lines[targetLine] = fixedJson;
      return lines.join("\n");
    }

    // Replace eval(expr) with Function-based approach
    const fixedFn = line.replace(
      /\beval\(([^)]+)\)/g,
      'new Function("return " + $1)()',
    );
    if (fixedFn !== line) {
      lines[targetLine] = fixedFn;
      return lines.join("\n");
    }

    return source;
  },
};

// --- Hardcoded secrets fixer ---

const secretsFixer: Fixer = {
  matches: (ruleId, title) =>
    ruleId.includes("hardcoded") ||
    ruleId.includes("secret") ||
    ruleId.includes("password") ||
    ruleId.includes("api-key") ||
    title.includes("hardcoded") ||
    title.includes("secret"),
  confidence: "high",
  description:
    "Replace hardcoded secrets with environment variable references.",
  fix(source, finding) {
    const lines = source.split("\n");
    const targetLine = finding.lineNumber - 1;

    if (targetLine < 0 || targetLine >= lines.length) return source;

    const line = lines[targetLine]!;

    // Match: const SECRET = "actual-value" -> const SECRET = process.env.SECRET ?? ""
    const fixed = line.replace(
      /(?:const|let|var)\s+(\w+)\s*=\s*(['"`])(?!process\.env)([^'"`]{8,})\2/,
      (_match, name: string, _q, _value) => {
        const envName = name.replace(/([a-z])([A-Z])/g, "$1_$2").toUpperCase();
        return `const ${name} = process.env.${envName} ?? ""`;
      },
    );

    if (fixed !== line) {
      lines[targetLine] = fixed;
      return lines.join("\n");
    }

    return source;
  },
};

const FIXERS: Fixer[] = [
  sqlInjectionFixer,
  xssFixer,
  evalFixer,
  secretsFixer,
];
