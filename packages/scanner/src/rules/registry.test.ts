import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect, beforeEach } from "vitest";
import { RuleRegistry } from "./registry.js";
import type { RuleDefinition } from "./registry.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

describe("RuleRegistry", () => {
  let registry: RuleRegistry;

  beforeEach(() => {
    registry = new RuleRegistry();
  });

  describe("loadRules", () => {
    it("loads bundled YAML rules from the default directory", () => {
      registry.loadRules(__dirname);
      expect(registry.size).toBeGreaterThan(0);
    });

    it("loads rules from both .yaml and .yml files", () => {
      registry.loadRules(__dirname);
      const all = registry.getAllRules();
      const ids = all.map((r) => r.id);
      // .yaml files: openclaw rules and supply-chain rules
      expect(ids.some((id) => id.startsWith("openclaw-"))).toBe(true);
      expect(ids.some((id) => id.startsWith("clawsec-preinstall"))).toBe(true);
      // .yml files: anthropic zero-day rules
      expect(ids.some((id) => id.startsWith("clawsec-azd-"))).toBe(true);
    });

    it("populates all required fields on each rule", () => {
      registry.loadRules(__dirname);
      for (const rule of registry.getAllRules()) {
        expect(rule.id).toBeTruthy();
        expect(rule.name).toBeTruthy();
        expect(rule.description).toBeTruthy();
        expect(rule.severity).toBeTruthy();
        expect(rule.source).toBeTruthy();
        expect(rule.language).toBeDefined();
        expect(rule.category).toBeTruthy();
      }
    });
  });

  describe("getRule", () => {
    it("returns a rule by ID", () => {
      registry.loadRules(__dirname);
      const rule = registry.getRule("clawsec-azd-001-incomplete-bounds-fix");
      expect(rule).toBeDefined();
      expect(rule!.id).toBe("clawsec-azd-001-incomplete-bounds-fix");
      expect(rule!.source).toBe("anthropic-red-team-2026");
    });

    it("returns undefined for non-existent rule", () => {
      registry.loadRules(__dirname);
      expect(registry.getRule("nonexistent-rule")).toBeUndefined();
    });
  });

  describe("getRulesByCategory", () => {
    it("filters rules by category", () => {
      registry.loadRules(__dirname);
      const securityRules = registry.getRulesByCategory("security");
      expect(securityRules.length).toBeGreaterThan(0);
      for (const rule of securityRules) {
        expect(rule.category).toBe("security");
      }
    });

    it("returns empty array for non-existent category", () => {
      registry.loadRules(__dirname);
      const result = registry.getRulesByCategory("nonexistent");
      expect(result).toEqual([]);
    });
  });

  describe("getRulesBySource", () => {
    it("filters rules by source", () => {
      registry.loadRules(__dirname);
      const openclawRules = registry.getRulesBySource("openclaw");
      expect(openclawRules.length).toBeGreaterThan(0);
      for (const rule of openclawRules) {
        expect(rule.source).toBe("openclaw");
      }
    });

    it("returns supply-chain rules by source", () => {
      registry.loadRules(__dirname);
      const scRules = registry.getRulesBySource("supply-chain");
      expect(scRules.length).toBeGreaterThan(0);
    });
  });

  describe("getAnthropicRules", () => {
    it("returns exactly 3 Anthropic zero-day rules", () => {
      registry.loadRules(__dirname);
      const azd = registry.getAnthropicRules();
      expect(azd).toHaveLength(3);
    });

    it("all Anthropic rules have anthropic-red-team-2026 source", () => {
      registry.loadRules(__dirname);
      const azd = registry.getAnthropicRules();
      for (const rule of azd) {
        expect(rule.source).toBe("anthropic-red-team-2026");
      }
    });

    it("Anthropic rules have correct IDs", () => {
      registry.loadRules(__dirname);
      const azd = registry.getAnthropicRules();
      const ids = azd.map((r) => r.id);
      expect(ids).toContain("clawsec-azd-001-incomplete-bounds-fix");
      expect(ids).toContain("clawsec-azd-002-unsafe-strcat-chain");
      expect(ids).toContain("clawsec-azd-003-compression-size-assumption");
    });
  });

  describe("getRulesBySeverity", () => {
    it("filters rules by severity level", () => {
      registry.loadRules(__dirname);
      const errors = registry.getRulesBySeverity("ERROR");
      expect(errors.length).toBeGreaterThan(0);
      for (const rule of errors) {
        expect(rule.severity).toBe("ERROR");
      }
    });
  });

  describe("mergeRules", () => {
    it("adds new rules from cloud/external source", () => {
      registry.loadRules(__dirname);
      const before = registry.size;

      const cloudRule: RuleDefinition = {
        id: "cloud-rule-001",
        name: "cloud-rule-001",
        description: "A rule from the cloud",
        severity: "WARNING",
        source: "clawsec-cloud",
        patterns: { pattern: "dangerousFunction(...)" },
        language: ["typescript"],
        category: "security",
      };

      registry.mergeRules([cloudRule]);
      expect(registry.size).toBe(before + 1);
      expect(registry.getRule("cloud-rule-001")).toBeDefined();
    });

    it("overwrites existing rule when merged with same ID", () => {
      registry.loadRules(__dirname);
      const existing = registry.getRule("clawsec-azd-001-incomplete-bounds-fix");
      expect(existing).toBeDefined();

      const updated: RuleDefinition = {
        ...existing!,
        description: "Updated description from cloud",
      };

      registry.mergeRules([updated]);
      const after = registry.getRule("clawsec-azd-001-incomplete-bounds-fix");
      expect(after!.description).toBe("Updated description from cloud");
    });
  });
});
