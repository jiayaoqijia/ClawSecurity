import type {
  GithubIntegration,
  Schedule,
  NotificationSettings,
} from "@/lib/types";

// eslint-disable-next-line @typescript-eslint/dot-notation -- Next.js inlines NEXT_PUBLIC_ at build time
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function getAuthHeaders(): Record<string, string> {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("clawsec_token");
    if (token) return { Authorization: `Bearer ${token}` };
  }
  return {};
}

async function apiFetch<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
      ...opts?.headers,
    },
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

export interface CheckoutSessionResponse {
  url: string;
}

export function createStripeCheckout(
  fixId: string,
  priceCents: number,
): Promise<CheckoutSessionResponse> {
  return apiFetch<CheckoutSessionResponse>("/api/v1/fix/checkout", {
    method: "POST",
    body: JSON.stringify({ fixId, priceCents }),
  });
}

export function getFixPatch(fixId: string): Promise<FixPatchResponse> {
  return apiFetch<FixPatchResponse>(
    `/api/v1/fix/${encodeURIComponent(fixId)}/patch`,
  );
}

// --- Billing endpoints ---

export interface BillingStatsResponse {
  totalSpent: number;
  totalLoc: number;
  paymentCount: number;
  averageRate: number;
}

export interface BillingHistoryItem {
  id: string;
  fixId: string;
  amount: number;
  method: string;
  status: string;
  createdAt: string;
}

export function getBillingStats(): Promise<BillingStatsResponse> {
  return apiFetch<BillingStatsResponse>("/api/v1/billing");
}

export function getBillingHistory(opts?: {
  days?: number;
  method?: string;
}): Promise<BillingHistoryItem[]> {
  const params = new URLSearchParams();
  if (opts?.days != null) params.set("days", String(opts.days));
  if (opts?.method) params.set("method", opts.method);
  const qs = params.toString();
  return apiFetch<BillingHistoryItem[]>(
    `/api/v1/billing/history${qs ? `?${qs}` : ""}`,
  );
}

// --- Worker endpoints ---

export interface WorkerResponse {
  id: string;
  name: string | null;
  status: string;
  lastHeartbeat: string | null;
  capacity: Record<string, unknown> | null;
  currentJobId: string | null;
}

export function getWorkers(): Promise<WorkerResponse[]> {
  return apiFetch<WorkerResponse[]>("/api/v1/workers");
}

// --- Pool endpoints ---

export interface PoolStatusResponse {
  activeWorkers: number;
  totalWorkers: number;
  queueDepth: number;
  avgScanTimeMs: number;
  utilization: number;
}

export function getPoolStatus(): Promise<PoolStatusResponse> {
  return apiFetch<PoolStatusResponse>("/api/v1/pool");
}

// --- Dashboard aggregation ---

export interface DashboardStats {
  totalScans: number;
  criticalFindings: number;
  fixesApplied: number;
  healthScore: number;
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const [rawScans, billing] = await Promise.all([
    apiFetch<ScanResponse[]>("/api/v1/scan").catch(() => [] as ScanResponse[]),
    apiFetch<BillingStatsResponse>("/api/v1/billing").catch(() => null),
  ]);

  const scans = Array.isArray(rawScans) ? rawScans : [];
  const completedScans = scans.filter((s) => s.status === "completed");
  const totalFindings = completedScans.reduce(
    (sum, s) => sum + s.findingsCount,
    0,
  );

  // Estimate critical findings as findings from scans (API doesn't break down by severity at scan level)
  // A real implementation would aggregate from findings endpoint
  const criticalFindings = totalFindings;
  const fixesApplied = billing?.paymentCount ?? 0;

  // Health score: 100 when no findings, decreases with unresolved findings
  const healthScore =
    totalFindings === 0
      ? 100
      : Math.max(0, Math.round(100 - (totalFindings - fixesApplied) * 5));

  return {
    totalScans: scans.length,
    criticalFindings,
    fixesApplied,
    healthScore,
  };
}

// --- Scan listing ---

export async function getScans(): Promise<ScanResponse[]> {
  const data = await apiFetch<ScanResponse[]>("/api/v1/scan");
  return Array.isArray(data) ? data : [];
}

// --- GitHub integration endpoints ---

export function getGithubIntegrations(): Promise<GithubIntegration[]> {
  return apiFetch<GithubIntegration[]>("/api/v1/github/repos");
}

export function addGithubIntegration(
  repoUrl: string,
): Promise<GithubIntegration> {
  return apiFetch<GithubIntegration>("/api/v1/github/repos", {
    method: "POST",
    body: JSON.stringify({ repoUrl }),
  });
}

export function removeGithubIntegration(id: string): Promise<void> {
  return apiFetch<void>(
    `/api/v1/github/repos/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

// --- Schedule endpoints ---

export function listSchedules(): Promise<Schedule[]> {
  return apiFetch<Schedule[]>("/api/v1/schedules");
}

export function createSchedule(data: {
  repoUrl: string;
  cronExpression: string;
  engines?: string[];
}): Promise<Schedule> {
  return apiFetch<Schedule>("/api/v1/schedules", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateSchedule(
  id: string,
  data: Partial<{ cronExpression: string; engines: string[]; enabled: boolean }>,
): Promise<Schedule> {
  return apiFetch<Schedule>(
    `/api/v1/schedules/${encodeURIComponent(id)}`,
    { method: "PUT", body: JSON.stringify(data) },
  );
}

export function deleteSchedule(id: string): Promise<void> {
  return apiFetch<void>(
    `/api/v1/schedules/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

// --- Notification endpoints ---

export function getNotificationSettings(): Promise<NotificationSettings> {
  return apiFetch<NotificationSettings>("/api/v1/notifications/settings");
}

export function updateNotificationSettings(
  data: Partial<NotificationSettings>,
): Promise<NotificationSettings> {
  return apiFetch<NotificationSettings>("/api/v1/notifications/settings", {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

// --- Subscription endpoints ---

export interface SubscriptionResponse {
  id: string;
  userId: string;
  tier: string;
  status: string;
  paymentMethod: string | null;
  stripeSubscriptionId: string | null;
  stripeCustomerId: string | null;
  cryptoWalletAddress: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  fixesUsedThisMonth: number;
  usageResetAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface UsageSummaryResponse {
  fixesUsedThisMonth: number;
  fixesRemaining: number;
  scansThisMonth: number;
  periodEnd: string;
}

export interface SubscriptionWithUsage {
  subscription: SubscriptionResponse;
  usage: UsageSummaryResponse;
}

export interface PlanDefinitionResponse {
  tier: string;
  name: string;
  priceMonthlyUsd: number;
  features: string[];
  limits: {
    scansPerMonth: number;
    fixesPerMonth: number;
    priorityQueue: boolean;
    teamMembers: number;
    apiAccess: boolean;
    dedicatedSupport: boolean;
  };
}

export function getSubscription(): Promise<SubscriptionWithUsage> {
  return apiFetch<SubscriptionWithUsage>("/api/v1/subscription");
}

export function getPlans(): Promise<PlanDefinitionResponse[]> {
  return apiFetch<PlanDefinitionResponse[]>("/api/v1/plans");
}

export function createSubscriptionCheckout(
  tier: string,
): Promise<CheckoutSessionResponse> {
  const successUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/billing?success=true`;
  const cancelUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/pricing?canceled=true`;
  return apiFetch<CheckoutSessionResponse>("/api/v1/subscription/checkout", {
    method: "POST",
    body: JSON.stringify({ tier, successUrl, cancelUrl }),
  });
}

export function cancelSubscription(): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>("/api/v1/subscription/cancel", {
    method: "POST",
  });
}

export function reactivateSubscription(): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>("/api/v1/subscription/reactivate", {
    method: "POST",
  });
}

export function changeSubscription(
  tier: string,
): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>("/api/v1/subscription/change", {
    method: "POST",
    body: JSON.stringify({ tier }),
  });
}

// --- Alert endpoints ---

export interface AlertResponse {
  id: string;
  type: string;
  severity: string;
  title: string;
  description: string;
  source: string;
  status: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface AlertStatsResponse {
  total: number;
  open: number;
  acknowledged: number;
  resolved: number;
  dismissed: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
}

export function getAlerts(params?: {
  severity?: string;
  status?: string;
  type?: string;
  limit?: number;
  offset?: number;
}): Promise<AlertResponse[]> {
  const qs = new URLSearchParams();
  if (params?.severity) qs.set("severity", params.severity);
  if (params?.status) qs.set("status", params.status);
  if (params?.type) qs.set("type", params.type);
  if (params?.limit != null) qs.set("limit", String(params.limit));
  if (params?.offset != null) qs.set("offset", String(params.offset));
  const q = qs.toString();
  return apiFetch<AlertResponse[]>(`/api/v1/alerts${q ? `?${q}` : ""}`);
}

export function getAlertById(id: string): Promise<AlertResponse> {
  return apiFetch<AlertResponse>(`/api/v1/alerts/${encodeURIComponent(id)}`);
}

export function getAlertStats(): Promise<AlertStatsResponse> {
  return apiFetch<AlertStatsResponse>("/api/v1/alerts/stats");
}

export function updateAlert(
  id: string,
  status: string,
): Promise<AlertResponse> {
  return apiFetch<AlertResponse>(
    `/api/v1/alerts/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify({ status }) },
  );
}

export function deleteAlert(id: string): Promise<void> {
  return apiFetch<void>(
    `/api/v1/alerts/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

// --- Dynamic analysis / I/O event endpoints ---

export interface IoEventResponse {
  id: string;
  sessionId: string;
  agentName: string;
  eventType: string;
  content: string;
  detections: Array<{ rule: string; severity: string; description: string }>;
  createdAt: string;
}

export interface DynamicStatsResponse {
  totalEvents: number;
  eventsWithDetections: number;
  eventsByType: Record<string, number>;
}

export function getDynamicEvents(params?: {
  eventType?: string;
  limit?: number;
  offset?: number;
}): Promise<IoEventResponse[]> {
  const qs = new URLSearchParams();
  if (params?.eventType) qs.set("eventType", params.eventType);
  if (params?.limit != null) qs.set("limit", String(params.limit));
  if (params?.offset != null) qs.set("offset", String(params.offset));
  const q = qs.toString();
  return apiFetch<IoEventResponse[]>(`/api/v1/dynamic/events${q ? `?${q}` : ""}`);
}

export function getDynamicStats(): Promise<DynamicStatsResponse> {
  return apiFetch<DynamicStatsResponse>("/api/v1/dynamic/stats");
}

// --- Policy endpoints ---

export interface PolicyConditionResponse {
  field: string;
  operator: string;
  value: string | number | string[];
}

export interface PolicyActionResponse {
  type: string;
  config?: Record<string, unknown>;
}

export interface PolicyResponse {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  priority: number;
  railType: string;
  conditions: PolicyConditionResponse[];
  actions: PolicyActionResponse[];
  owaspRisks: string[];
  scope?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface PolicyTemplateResponse {
  id: string;
  name: string;
  description: string;
  railType: string;
  owaspRisks: string[];
}

export function getPolicies(params?: {
  railType?: string;
  enabled?: boolean;
}): Promise<PolicyResponse[]> {
  const qs = new URLSearchParams();
  if (params?.railType) qs.set("railType", params.railType);
  if (params?.enabled !== undefined) qs.set("enabled", String(params.enabled));
  const q = qs.toString();
  return apiFetch<PolicyResponse[]>(`/api/v1/policies${q ? `?${q}` : ""}`);
}

export function getPolicy(id: string): Promise<PolicyResponse> {
  return apiFetch<PolicyResponse>(`/api/v1/policies/${encodeURIComponent(id)}`);
}

export function createPolicyApi(data: {
  name: string;
  description?: string;
  enabled?: boolean;
  priority?: number;
  railType: string;
  conditions: PolicyConditionResponse[];
  actions: PolicyActionResponse[];
  owaspRisks?: string[];
}): Promise<PolicyResponse> {
  return apiFetch<PolicyResponse>("/api/v1/policies", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updatePolicyApi(
  id: string,
  data: Partial<{
    name: string;
    description: string;
    enabled: boolean;
    priority: number;
    railType: string;
    conditions: PolicyConditionResponse[];
    actions: PolicyActionResponse[];
    owaspRisks: string[];
  }>,
): Promise<PolicyResponse> {
  return apiFetch<PolicyResponse>(
    `/api/v1/policies/${encodeURIComponent(id)}`,
    { method: "PUT", body: JSON.stringify(data) },
  );
}

export function deletePolicyApi(id: string): Promise<{ success: boolean }> {
  return apiFetch<{ success: boolean }>(
    `/api/v1/policies/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

export function getPolicyTemplates(): Promise<PolicyTemplateResponse[]> {
  return apiFetch<PolicyTemplateResponse[]>("/api/v1/policies/templates");
}

// --- Tool call endpoints ---

export interface ToolCallResponse {
  id: string;
  agentId: string;
  toolName: string;
  parameters: Record<string, unknown>;
  result?: unknown;
  riskScore: number;
  blocked: boolean;
  policyId?: string;
  mcpServer?: string;
  mcpServerVerified?: boolean;
  timestamp: string;
}

export interface ToolStatsResponse {
  totalCalls: number;
  blockedCalls: number;
  callsByTool: Record<string, number>;
  blockedByTool: Record<string, number>;
}

export function getToolCalls(params?: {
  agentId?: string;
  toolName?: string;
  mcpServer?: string;
  blocked?: boolean;
  limit?: number;
  offset?: number;
}): Promise<ToolCallResponse[]> {
  const qs = new URLSearchParams();
  if (params?.agentId) qs.set("agentId", params.agentId);
  if (params?.toolName) qs.set("toolName", params.toolName);
  if (params?.mcpServer) qs.set("mcpServer", params.mcpServer);
  if (params?.blocked !== undefined) qs.set("blocked", String(params.blocked));
  if (params?.limit != null) qs.set("limit", String(params.limit));
  if (params?.offset != null) qs.set("offset", String(params.offset));
  const q = qs.toString();
  return apiFetch<ToolCallResponse[]>(`/api/v1/tools/calls${q ? `?${q}` : ""}`);
}

export function getToolStats(agentId?: string): Promise<ToolStatsResponse> {
  const qs = agentId ? `?agentId=${encodeURIComponent(agentId)}` : "";
  return apiFetch<ToolStatsResponse>(`/api/v1/tools/stats${qs}`);
}

// --- MCP server endpoints ---

export interface McpServerResponse {
  id: string;
  name: string;
  url: string;
  verified: boolean;
  trustLevel: string;
  allowedTools: string[];
  lastAuditAt: string | null;
}

export function getMcpServers(): Promise<{ servers: McpServerResponse[] }> {
  return apiFetch<{ servers: McpServerResponse[] }>("/api/v1/mcp/servers");
}

// --- Demo scan endpoint (no auth required) ---

export async function submitDemoScan(repoUrl: string): Promise<{ scanId: string; status: string; message: string }> {
  return apiFetch("/api/v1/demo/scan", {
    method: "POST",
    body: JSON.stringify({ repoUrl }),
  });
}

// --- Advisory endpoints ---

export interface AdvisoryResponse {
  id: string;
  severity: string;
  type: string;
  title: string;
  description: string;
  cvssScore: number | null;
  nvdUrl: string | null;
  affectedSkills: string[];
  action: string;
  source: string;
  createdAt: string;
  updatedAt: string;
}

export function getAdvisories(params?: {
  severity?: string;
  type?: string;
  limit?: number;
  offset?: number;
}): Promise<AdvisoryResponse[]> {
  const qs = new URLSearchParams();
  if (params?.severity) qs.set("severity", params.severity);
  if (params?.type) qs.set("type", params.type);
  if (params?.limit != null) qs.set("limit", String(params.limit));
  if (params?.offset != null) qs.set("offset", String(params.offset));
  const q = qs.toString();
  return apiFetch<AdvisoryResponse[]>(`/api/v1/advisories${q ? `?${q}` : ""}`);
}

export function getAdvisory(id: string): Promise<AdvisoryResponse> {
  return apiFetch<AdvisoryResponse>(
    `/api/v1/advisories/${encodeURIComponent(id)}`,
  );
}

export function pollAdvisories(): Promise<{ polled: number; newAdvisories: number }> {
  return apiFetch<{ polled: number; newAdvisories: number }>(
    "/api/v1/advisories/poll",
    { method: "POST" },
  );
}

// --- Skill scan endpoints ---

export interface SkillScanResponse {
  skillName: string;
  skillPath: string;
  trustLevel: string;
  integrityStatus: string;
  findings: Array<{
    id: string;
    severity: string;
    pattern: string;
    description: string;
    file: string;
    line?: number;
    evidence?: string;
    category: string;
  }>;
  checksums: Array<{
    filePath: string;
    sha256: string;
    verifiedAt: string;
    status: string;
  }>;
  scannedAt: string;
}

export function getSkillScans(): Promise<SkillScanResponse[]> {
  return apiFetch<SkillScanResponse[]>("/api/v1/skills/scans");
}

export { API_BASE };
