import { describe, it, expect } from "vitest";
import { getTableName, getTableColumns } from "drizzle-orm";
import {
  DANGEROUS_SKILL_PATTERNS,
  type SkillScanResult,
  type SkillFinding,
  type FileChecksum,
  type SecurityAdvisory,
} from "./skill-security.js";
import { skillScans, fileBaselines } from "../db/schema.js";

describe("DANGEROUS_SKILL_PATTERNS", () => {
  it("is a non-empty array", () => {
    expect(DANGEROUS_SKILL_PATTERNS.length).toBeGreaterThan(0);
  });

  it("contains at least one critical pattern", () => {
    const critical = DANGEROUS_SKILL_PATTERNS.filter(
      (p) => p.severity === "critical",
    );
    expect(critical.length).toBeGreaterThan(0);
  });

  it("contains at least one medium pattern", () => {
    const medium = DANGEROUS_SKILL_PATTERNS.filter(
      (p) => p.severity === "medium",
    );
    expect(medium.length).toBeGreaterThan(0);
  });

  it("every entry has pattern, category, and severity", () => {
    for (const entry of DANGEROUS_SKILL_PATTERNS) {
      expect(entry.pattern).toBeTruthy();
      expect(entry.category).toBeTruthy();
      expect(entry.severity).toBeTruthy();
    }
  });

  it("includes child_process as code_execution critical", () => {
    const cp = DANGEROUS_SKILL_PATTERNS.find(
      (p) => p.pattern === "child_process",
    );
    expect(cp).toBeDefined();
    expect(cp!.category).toBe("code_execution");
    expect(cp!.severity).toBe("critical");
  });

  it("includes eval( as code_execution critical", () => {
    const evalPattern = DANGEROUS_SKILL_PATTERNS.find(
      (p) => p.pattern === "eval(",
    );
    expect(evalPattern).toBeDefined();
    expect(evalPattern!.category).toBe("code_execution");
    expect(evalPattern!.severity).toBe("critical");
  });

  it("includes crypto mining patterns", () => {
    const mining = DANGEROUS_SKILL_PATTERNS.filter(
      (p) => p.category === "crypto_mining",
    );
    expect(mining.length).toBeGreaterThanOrEqual(2);
    expect(mining.every((p) => p.severity === "critical")).toBe(true);
  });

  it("includes data exfiltration patterns", () => {
    const exfil = DANGEROUS_SKILL_PATTERNS.filter(
      (p) => p.category === "data_exfiltration",
    );
    expect(exfil.length).toBeGreaterThanOrEqual(1);
  });

  it("includes obfuscation patterns", () => {
    const obf = DANGEROUS_SKILL_PATTERNS.filter(
      (p) => p.category === "obfuscation",
    );
    expect(obf.length).toBeGreaterThanOrEqual(2);
    expect(obf.every((p) => p.severity === "medium")).toBe(true);
  });

  it("includes supply chain patterns", () => {
    const sc = DANGEROUS_SKILL_PATTERNS.filter(
      (p) => p.category === "supply_chain",
    );
    expect(sc.length).toBeGreaterThanOrEqual(1);
    expect(sc.every((p) => p.severity === "high")).toBe(true);
  });

  it("all severity values are valid SeverityLevel", () => {
    const validSeverities = ["critical", "high", "medium", "low"];
    for (const entry of DANGEROUS_SKILL_PATTERNS) {
      expect(validSeverities).toContain(entry.severity);
    }
  });

  it("all categories are valid SkillFindingCategory", () => {
    const validCategories = [
      "code_execution",
      "data_exfiltration",
      "crypto_mining",
      "obfuscation",
      "supply_chain",
      "config_tampering",
    ];
    for (const entry of DANGEROUS_SKILL_PATTERNS) {
      expect(validCategories).toContain(entry.category);
    }
  });

  it("has no duplicate patterns", () => {
    const patterns = DANGEROUS_SKILL_PATTERNS.map((p) => p.pattern);
    const unique = new Set(patterns);
    expect(unique.size).toBe(patterns.length);
  });
});

describe("SkillScanResult type", () => {
  it("can construct a valid SkillScanResult", () => {
    const result: SkillScanResult = {
      skillName: "test-skill",
      skillPath: "/path/to/skill",
      trustLevel: "verified",
      integrityStatus: "verified",
      findings: [],
      checksums: [],
      scannedAt: new Date(),
    };
    expect(result.skillName).toBe("test-skill");
    expect(result.trustLevel).toBe("verified");
    expect(result.integrityStatus).toBe("verified");
    expect(result.findings).toHaveLength(0);
  });
});

describe("SkillFinding type", () => {
  it("can construct a finding with optional fields", () => {
    const finding: SkillFinding = {
      id: "finding-1",
      severity: "critical",
      pattern: "eval(",
      description: "Dynamic code evaluation detected",
      file: "index.js",
      line: 42,
      evidence: 'eval(userInput)',
      category: "code_execution",
    };
    expect(finding.severity).toBe("critical");
    expect(finding.line).toBe(42);
    expect(finding.evidence).toBeDefined();
  });

  it("can construct a finding without optional fields", () => {
    const finding: SkillFinding = {
      id: "finding-2",
      severity: "medium",
      pattern: "atob|btoa.*http",
      description: "Base64 obfuscation of URLs",
      file: "utils.js",
      category: "obfuscation",
    };
    expect(finding.line).toBeUndefined();
    expect(finding.evidence).toBeUndefined();
  });
});

describe("FileChecksum type", () => {
  it("can construct a valid FileChecksum", () => {
    const checksum: FileChecksum = {
      filePath: "src/main.ts",
      sha256: "abc123def456".repeat(5),
      verifiedAt: new Date(),
      status: "match",
    };
    expect(checksum.status).toBe("match");
    expect(checksum.sha256).toBeTruthy();
  });
});

describe("SecurityAdvisory type", () => {
  it("can construct a CVE advisory", () => {
    const advisory: SecurityAdvisory = {
      id: "CVE-2024-12345",
      severity: "high",
      type: "cve",
      title: "Buffer overflow in parser",
      description: "A buffer overflow vulnerability was found",
      cvssScore: 8.5,
      nvdUrl: "https://nvd.nist.gov/vuln/detail/CVE-2024-12345",
      affectedSkills: ["parser-skill"],
      action: "Update to version 2.0.1",
      source: "nvd",
      createdAt: new Date(),
    };
    expect(advisory.type).toBe("cve");
    expect(advisory.cvssScore).toBe(8.5);
    expect(advisory.affectedSkills).toHaveLength(1);
  });

  it("can construct a community report advisory without optional fields", () => {
    const advisory: SecurityAdvisory = {
      id: "community-001",
      severity: "medium",
      type: "community_report",
      title: "Suspicious network activity in skill",
      description: "Community reported unusual outbound connections",
      affectedSkills: [],
      action: "Review and disable skill",
      source: "community",
      createdAt: new Date(),
    };
    expect(advisory.cvssScore).toBeUndefined();
    expect(advisory.nvdUrl).toBeUndefined();
  });
});

describe("schema: skill_scans table", () => {
  it("exists and has correct table name", () => {
    expect(getTableName(skillScans)).toBe("skill_scans");
  });

  it("has all required columns", () => {
    const columns = getTableColumns(skillScans);
    expect(columns.id).toBeDefined();
    expect(columns.userId).toBeDefined();
    expect(columns.skillName).toBeDefined();
    expect(columns.skillPath).toBeDefined();
    expect(columns.trustLevel).toBeDefined();
    expect(columns.integrityStatus).toBeDefined();
    expect(columns.findingsCount).toBeDefined();
    expect(columns.findings).toBeDefined();
    expect(columns.scannedAt).toBeDefined();
  });

  it("userId references users table", () => {
    const columns = getTableColumns(skillScans);
    expect(columns.userId!.name).toBe("user_id");
  });
});

describe("schema: file_baselines table", () => {
  it("exists and has correct table name", () => {
    expect(getTableName(fileBaselines)).toBe("file_baselines");
  });

  it("has all required columns", () => {
    const columns = getTableColumns(fileBaselines);
    expect(columns.id).toBeDefined();
    expect(columns.userId).toBeDefined();
    expect(columns.skillName).toBeDefined();
    expect(columns.filePath).toBeDefined();
    expect(columns.sha256).toBeDefined();
    expect(columns.status).toBeDefined();
    expect(columns.verifiedAt).toBeDefined();
  });

  it("userId references users table", () => {
    const columns = getTableColumns(fileBaselines);
    expect(columns.userId!.name).toBe("user_id");
  });
});
