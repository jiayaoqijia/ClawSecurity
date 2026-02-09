export interface ScanRequest {
  repoUrl: string;
}

export interface ScanResponse {
  id: string;
  repoUrl: string;
  status: string;
  findingsCount: number;
  createdAt: string;
}

export interface FindingResponse {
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

export interface FixPreviewResponse {
  findingId: string;
  redactedPatch: string;
  locCount: number;
  priceCents: number;
  currency: string;
}

export interface FixPurchaseRequest {
  findingId: string;
  paymentMethod: "stripe" | "crypto";
}

export interface QuoteResponse {
  fixId: string;
  locCount: number;
  priceCents: number;
  currency: string;
  previewUrl: string;
}
