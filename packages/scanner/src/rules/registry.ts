import { readFileSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const __dirname = dirname(fileURLToPath(import.meta.url));
const BUNDLED_RULES_DIR = __dirname;

export type RuleSeverity = "ERROR" | "WARNING" | "INFO";

export interface RuleDefinition {
  id: string;
  name: string;
  description: string;
  severity: RuleSeverity;
  source: string;
  patterns: unknown;
  language: string[];
  category: string;
}

interface RawYamlRule {
  id: string;
  languages: string[];
  severity: string;
  message: string;
  pattern?: unknown;
  patterns?: unknown;
  "pattern-either"?: unknown;
  "pattern-regex"?: unknown;
  metadata?: {
    category?: string;
    source?: string;
    [key: string]: unknown;
  };
}

interface RawYamlFile {
  rules: RawYamlRule[];
}

function deriveSource(filePath: string, meta?: RawYamlRule["metadata"]): string {
  if (meta?.source && typeof meta.source === "string") return meta.source;
  const fileName = filePath.split("/").pop() ?? "";
  if (fileName.startsWith("anthropic")) return "anthropic-red-team-2026";
  if (fileName.startsWith("openclaw")) return "openclaw";
  if (fileName.startsWith("supply-chain")) return "supply-chain";
  return "clawsec-bundled";
}

function extractPatterns(rule: RawYamlRule): unknown {
  if (rule.patterns) return rule.patterns;
  if (rule.pattern) return rule.pattern;
  if (rule["pattern-either"]) return rule["pattern-either"];
  if (rule["pattern-regex"]) return rule["pattern-regex"];
  return null;
}

function toRuleDefinition(raw: RawYamlRule, filePath: string): RuleDefinition {
  const source = deriveSource(filePath, raw.metadata);
  return {
    id: raw.id,
    name: raw.id,
    description: raw.message,
    severity: raw.severity as RuleSeverity,
    source,
    patterns: extractPatterns(raw),
    language: raw.languages,
    category: raw.metadata?.category ?? "security",
  };
}

export class RuleRegistry {
  private rules: Map<string, RuleDefinition> = new Map();

  /** Load all bundled YAML rules from the rules directory. */
  loadRules(rulesDir: string = BUNDLED_RULES_DIR): void {
    const files = readdirSync(rulesDir).filter(
      (f) => f.endsWith(".yaml") || f.endsWith(".yml"),
    );

    for (const file of files) {
      const filePath = resolve(rulesDir, file);
      const content = readFileSync(filePath, "utf-8");
      const parsed = parse(content) as RawYamlFile;

      if (!parsed?.rules || !Array.isArray(parsed.rules)) continue;

      for (const raw of parsed.rules) {
        const def = toRuleDefinition(raw, filePath);
        this.rules.set(def.id, def);
      }
    }
  }

  /** Merge additional rules (e.g., fetched from cloud). Existing IDs are overwritten. */
  mergeRules(definitions: RuleDefinition[]): void {
    for (const def of definitions) {
      this.rules.set(def.id, def);
    }
  }

  /** Get all loaded rules. */
  getAllRules(): RuleDefinition[] {
    return Array.from(this.rules.values());
  }

  /** Get a single rule by ID, or undefined. */
  getRule(id: string): RuleDefinition | undefined {
    return this.rules.get(id);
  }

  /** Filter rules by category (e.g., "security"). */
  getRulesByCategory(category: string): RuleDefinition[] {
    return this.getAllRules().filter((r) => r.category === category);
  }

  /** Filter rules by source (e.g., "anthropic-red-team-2026", "openclaw"). */
  getRulesBySource(source: string): RuleDefinition[] {
    return this.getAllRules().filter((r) => r.source === source);
  }

  /** Get Anthropic red-team zero-day rules. */
  getAnthropicRules(): RuleDefinition[] {
    return this.getRulesBySource("anthropic-red-team-2026");
  }

  /** Filter rules by severity level. */
  getRulesBySeverity(severity: RuleSeverity): RuleDefinition[] {
    return this.getAllRules().filter((r) => r.severity === severity);
  }

  /** Total number of loaded rules. */
  get size(): number {
    return this.rules.size;
  }
}
