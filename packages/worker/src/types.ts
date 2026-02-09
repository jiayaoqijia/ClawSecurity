// Workflow input/output types for Temporal workflows

export interface ScanWorkflowInput {
  scanId: string;
  repoUrl: string;
  engines?: string[];
}

export interface FixWorkflowInput {
  fixId: string;
  findingId: string;
  scanId: string;
  /** Pre-fetched finding data; when provided, readSourceFile uses it instead of a DB lookup. */
  finding?: {
    engine: string;
    ruleId: string;
    severity: string;
    filePath: string;
    lineNumber: number;
    title: string;
    description: string;
    fixAvailable: boolean;
    estimatedLoc: number;
  };
}

export interface ScanWorkflowResult {
  scanId: string;
  findingsCount: number;
  status: "completed" | "failed";
  duration: number;
}

export interface FixWorkflowResult {
  fixId: string;
  status: "completed" | "failed";
  patch?: string;
  locCount?: number;
  priceCents?: number;
}
