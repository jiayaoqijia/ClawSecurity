/** Source indicating where a finding originated. */
export type FindingSource =
  | "cloud"
  | "desktop-watcher"
  | "desktop-process"
  | "desktop-network"
  | "desktop-skill";

/** Action types that a desktop agent can observe. */
export type AgentAction = "spawn" | "file_write" | "network" | "exec";

/** A single agent activity log entry from the desktop agent. */
export interface AgentActivityEntry {
  id: string;
  timestamp: string;
  agentName: string;
  pid: number;
  action: AgentAction;
  target: string;
  riskScore: number;
  blocked: boolean;
}

/** A versioned security rule synced between cloud and desktop. */
export interface RuleVersion {
  ruleId: string;
  version: number;
  content: string;
  updatedAt: string;
}

/** Payload sent from desktop agent to cloud for sync. */
export interface SyncPayload {
  findings: SyncFinding[];
  activities: AgentActivityEntry[];
  lastSyncAt: string;
}

/** A finding included in a sync payload (subset needed for dedup). */
export interface SyncFinding {
  engine: string;
  ruleId: string;
  severity: string;
  filePath: string;
  lineNumber: number;
  title: string;
  description: string;
  source: FindingSource;
  fingerprint: string;
  owaspCategory?: string;
  cweId?: string;
}

/** Response returned after processing a sync payload. */
export interface SyncResponse {
  accepted: number;
  rejected: number;
  errors: string[];
  subscription?: import("./subscription.js").SubscriptionSummary;
  usage?: import("./subscription.js").UsageSummary;
}

/** Sync status information for a user. */
export interface SyncStatus {
  lastSyncAt: string | null;
  pendingFindings: number;
  pendingActivities: number;
}

/** Desktop agent configuration settings. */
export interface DesktopSettings {
  watchPaths: string[];
  ignorePatterns: string[];
  scanInterval: number;
  cpuThreshold: number;
  memoryThreshold: number;
  cloudSync: boolean;
  apiKey: string;
}

/** Breakdown of security scores by desktop monitoring component. */
export interface SecurityScoreBreakdown {
  fileWatch: number;
  processMonitor: number;
  networkInspector: number;
  skillScanner: number;
}

/** Overall security score (0-100) with per-component breakdown. */
export interface SecurityScore {
  score: number;
  breakdown: SecurityScoreBreakdown;
}
