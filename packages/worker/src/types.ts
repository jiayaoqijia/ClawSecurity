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
