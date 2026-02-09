export type ScanEngine =
  | "semgrep"
  | "bandit"
  | "trivy"
  | "osv-scanner"
  | "openclaw-monitor";

export type SeverityLevel = "critical" | "high" | "medium" | "low";

export interface Finding {
  id: string;
  scanId: string;
  engine: string;
  ruleId: string;
  severity: string;
  filePath: string;
  lineNumber: number;
  title: string;
  description: string;
  owaspCategory?: string;
  cweId?: string;
  fixAvailable: boolean;
  estimatedLoc: number;
}

export interface ScanResult {
  scanId: string;
  target: string;
  timestamp: string;
  summary: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    total: number;
  };
  findings: Finding[];
}

export interface EngineConfig {
  enabled: boolean;
  rules?: string[];
  timeout?: number;
  customRulesDir?: string;
}
