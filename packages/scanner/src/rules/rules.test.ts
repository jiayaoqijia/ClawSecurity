import { readFileSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect } from "vitest";
import { parse } from "yaml";

const __dirname = dirname(fileURLToPath(import.meta.url));
const RULES_DIR = __dirname;

const REQUIRED_RULE_FIELDS = ["id", "message", "severity", "languages"] as const;
const VALID_SEVERITIES = ["ERROR", "WARNING", "INFO"];

function getYamlFiles(): string[] {
  return readdirSync(RULES_DIR).filter((f) => f.endsWith(".yaml") || f.endsWith(".yml"));
}

describe("Semgrep rule YAML files", () => {
  const yamlFiles = getYamlFiles();

  it("should have at least one YAML rule file", () => {
    expect(yamlFiles.length).toBeGreaterThanOrEqual(1);
  });

  for (const file of yamlFiles) {
    describe(file, () => {
      const filePath = resolve(RULES_DIR, file);
      const content = readFileSync(filePath, "utf-8");
      let parsed: unknown;

      it("should be valid YAML", () => {
        parsed = parse(content);
        expect(parsed).toBeDefined();
        expect(parsed).not.toBeNull();
      });

      it("should have a rules array", () => {
        parsed = parse(content);
        expect(parsed).toHaveProperty("rules");
        expect(Array.isArray((parsed as { rules: unknown[] }).rules)).toBe(true);
      });

      it("each rule should have required fields", () => {
        parsed = parse(content);
        const rules = (parsed as { rules: Record<string, unknown>[] }).rules;

        for (const rule of rules) {
          for (const field of REQUIRED_RULE_FIELDS) {
            expect(rule).toHaveProperty(
              field,
              expect.anything(),
            );
          }

          // Must have at least one pattern field
          const hasPattern =
            "pattern" in rule ||
            "patterns" in rule ||
            "pattern-either" in rule ||
            "pattern-regex" in rule;
          expect(hasPattern).toBe(true);
        }
      });

      it("each rule should have a valid severity", () => {
        parsed = parse(content);
        const rules = (parsed as { rules: Record<string, unknown>[] }).rules;

        for (const rule of rules) {
          expect(VALID_SEVERITIES).toContain(rule.severity);
        }
      });

      it("each rule should have unique id", () => {
        parsed = parse(content);
        const rules = (parsed as { rules: Record<string, unknown>[] }).rules;
        const ids = rules.map((r) => r.id);
        expect(new Set(ids).size).toBe(ids.length);
      });

      it("each rule should have metadata with cwe and owasp", () => {
        parsed = parse(content);
        const rules = (parsed as { rules: Record<string, unknown>[] }).rules;

        for (const rule of rules) {
          expect(rule).toHaveProperty("metadata");
          const meta = rule.metadata as Record<string, unknown>;
          expect(meta).toHaveProperty("cwe");
          expect(meta).toHaveProperty("owasp");
          expect(Array.isArray(meta.cwe)).toBe(true);
          expect(Array.isArray(meta.owasp)).toBe(true);
        }
      });
    });
  }
});
