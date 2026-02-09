const API_BASE = process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:3001";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function apiFetch<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...opts?.headers },
    ...opts,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(
      (body as Record<string, string>).error ?? res.statusText,
      res.status,
    );
  }
  return res.json() as Promise<T>;
}

// --- Scan endpoints ---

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

export interface FixPurchaseResponse {
  fixId: string;
  status: string;
}

export interface FixPatchResponse {
  patch: string;
}

export function submitScan(repoUrl: string): Promise<ScanResponse> {
  return apiFetch<ScanResponse>("/api/v1/scan", {
    method: "POST",
    body: JSON.stringify({ repoUrl }),
  });
}

export function getScan(id: string): Promise<ScanResponse> {
  return apiFetch<ScanResponse>(`/api/v1/scan/${encodeURIComponent(id)}`);
}

export function getScanFindings(
  id: string,
  opts?: { severity?: string; limit?: number; offset?: number },
): Promise<FindingResponse[]> {
  const params = new URLSearchParams();
  if (opts?.severity) params.set("severity", opts.severity);
  if (opts?.limit != null) params.set("limit", String(opts.limit));
  if (opts?.offset != null) params.set("offset", String(opts.offset));
  const qs = params.toString();
  return apiFetch<FindingResponse[]>(
    `/api/v1/scan/${encodeURIComponent(id)}/findings${qs ? `?${qs}` : ""}`,
  );
}

export function getFixPreview(findingId: string): Promise<FixPreviewResponse> {
  return apiFetch<FixPreviewResponse>("/api/v1/fix/preview", {
    method: "POST",
    body: JSON.stringify({ findingId }),
  });
}

export function purchaseFix(
  fixId: string,
  paymentMethod: "stripe" | "crypto",
): Promise<FixPurchaseResponse> {
  return apiFetch<FixPurchaseResponse>("/api/v1/fix/purchase", {
    method: "POST",
    body: JSON.stringify({ fixId, paymentMethod }),
  });
}

export function getFixPatch(fixId: string): Promise<FixPatchResponse> {
  return apiFetch<FixPatchResponse>(
    `/api/v1/fix/${encodeURIComponent(fixId)}/patch`,
  );
}

export { API_BASE };
