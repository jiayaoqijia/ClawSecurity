import type { SeverityLevel } from "./scanner.js";

/** Trust level for a skill package. */
export type SkillTrustLevel = "trusted" | "verified" | "unknown" | "blocked";

/** Integrity verification status for a skill's files. */
export type IntegrityStatus =
  | "verified"
  | "drift_detected"
  | "failed"
  | "no_baseline";

/** Category of dangerous pattern found in a skill. */
export type SkillFindingCategory =
  | "code_execution"
  | "data_exfiltration"
  | "crypto_mining"
  | "obfuscation"
  | "supply_chain"
  | "config_tampering";

/** File checksum verification status. */
export type ChecksumStatus = "match" | "mismatch" | "new" | "missing";

/** Type of security advisory for skill scanning (extends base AdvisoryType with community_report). */
export type SkillAdvisoryType =
  | "cve"
  | "vulnerable_skill"
  | "prompt_injection"
  | "tampering_attempt"
  | "community_report";

/** Result of scanning a skill for dangerous patterns. */
export interface SkillScanResult {
  skillName: string;
  skillPath: string;
  trustLevel: SkillTrustLevel;
  integrityStatus: IntegrityStatus;
  findings: SkillFinding[];
  checksums: FileChecksum[];
  scannedAt: Date;
}

/** A single dangerous pattern finding within a skill. */
export interface SkillFinding {
  id: string;
  severity: SeverityLevel;
  pattern: string;
  description: string;
  file: string;
  line?: number;
  evidence?: string;
  category: SkillFindingCategory;
}

/** SHA-256 checksum for a single file with drift detection status. */
export interface FileChecksum {
  filePath: string;
  sha256: string;
  verifiedAt: Date;
  status: ChecksumStatus;
}

/** A security advisory from NVD, community reports, or internal detection. */
export interface SecurityAdvisory {
  id: string;
  severity: SeverityLevel;
  type: SkillAdvisoryType;
  title: string;
  description: string;
  cvssScore?: number;
  nvdUrl?: string;
  affectedSkills: string[];
  action: string;
  source: string;
  createdAt: Date;
}

/** A single dangerous pattern definition used by the skill scanner. */
export interface DangerousSkillPattern {
  pattern: string;
  category: SkillFindingCategory;
  severity: SeverityLevel;
}

/**
 * Dangerous patterns to detect in skill code.
 * Ported from OpenClaw's skill-scanner.ts.
 */
export const DANGEROUS_SKILL_PATTERNS: readonly DangerousSkillPattern[] = [
  // Critical: code execution
  {
    pattern: "child_process",
    category: "code_execution",
    severity: "critical",
  },
  { pattern: "eval(", category: "code_execution", severity: "critical" },
  {
    pattern: "new Function(",
    category: "code_execution",
    severity: "critical",
  },
  // Critical: crypto mining
  { pattern: "stratum://", category: "crypto_mining", severity: "critical" },
  { pattern: "xmrig", category: "crypto_mining", severity: "critical" },
  // Critical: data exfiltration
  {
    pattern: "process.env.*fetch",
    category: "data_exfiltration",
    severity: "critical",
  },
  // High: supply chain
  {
    pattern: "postinstall.*curl",
    category: "supply_chain",
    severity: "high",
  },
  {
    pattern: "preinstall.*wget",
    category: "supply_chain",
    severity: "high",
  },
  // Medium: obfuscation
  {
    pattern: "WebSocket.*:[0-9]{4,5}",
    category: "obfuscation",
    severity: "medium",
  },
  {
    pattern: "\\\\x[0-9a-f]{20,}",
    category: "obfuscation",
    severity: "medium",
  },
  {
    pattern: "atob|btoa.*http",
    category: "obfuscation",
    severity: "medium",
  },
  // Low: config tampering
  {
    pattern: "fs.writeFile.*config",
    category: "config_tampering",
    severity: "low",
  },
] as const;
