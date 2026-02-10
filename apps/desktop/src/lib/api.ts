import { core } from "@tauri-apps/api";
import type { SubscriptionSummary, UsageSummary } from "@clawsec/shared";

/** Generic command result from Rust backend. */
export interface CommandResult<T> {
  success: boolean;
  data: T | null;
  error: string | null;
}

/** A local finding from SQLite. */
export interface LocalFinding {
  id: string;
  scan_id: string | null;
  source: string;
  engine: string;
  rule_id: string;
  severity: string;
  file_path: string;
  line_number: number | null;
  title: string;
  description: string | null;
  synced_at: string | null;
  dismissed: boolean;
}

/** An agent activity log entry. */
export interface ActivityLogEntry {
  id: number;
  timestamp: string;
  agent_name: string | null;
  pid: number | null;
  action: string;
  target: string | null;
  risk_score: number | null;
  blocked: boolean;
}

/** A rule version record. */
export interface RuleVersion {
  rule_id: string;
  version: string;
  content: string;
  updated_at: string | null;
}

/** Aggregate finding statistics. */
export interface FindingStats {
  critical: number;
  high: number;
  medium: number;
  low: number;
  total: number;
  unsynced: number;
}

/** Invoke a Tauri command and unwrap the result. */
async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const result = await core.invoke<CommandResult<T>>(cmd, args);
  if (!result.success || result.data === null) {
    throw new Error(result.error ?? "Unknown error");
  }
  return result.data;
}

/** Get all findings from the local database. */
export async function getFindings(includeDismissed = false): Promise<LocalFinding[]> {
  return invoke<LocalFinding[]>("get_findings", {
    includeDismissed: includeDismissed,
  });
}

/** Get recent activity log entries. */
export async function getActivity(limit = 100): Promise<ActivityLogEntry[]> {
  return invoke<ActivityLogEntry[]>("get_activity_log", { limit });
}

/** Start watching directories for file changes. */
export async function startWatching(watchPaths: string[]): Promise<string> {
  return invoke<string>("start_watching", { watchPaths });
}

/** Stop watching directories. */
export async function stopWatching(): Promise<string> {
  return invoke<string>("stop_watching");
}

/** Run a security scan on a target path. */
export async function triggerScan(
  targetPath: string,
  engines?: string[],
): Promise<string> {
  return invoke<string>("run_scan", {
    request: { target_path: targetPath, engines },
  });
}

/** Get status of a running scan. */
export async function getScanStatus(scanId: string): Promise<string> {
  return invoke<string>("get_scan_status", { scanId });
}

/** Dismiss a finding by ID. */
export async function dismissFinding(findingId: string): Promise<string> {
  return invoke<string>("dismiss_finding", { findingId });
}

/** Sync unsynced findings to the cloud. */
export async function syncToCloud(): Promise<number> {
  return invoke<number>("sync_findings");
}

/** Check for and apply rule updates. */
export async function checkRuleUpdates(): Promise<number> {
  return invoke<number>("update_rules");
}

/** Get installed rule versions. */
export async function getRules(): Promise<RuleVersion[]> {
  return invoke<RuleVersion[]>("get_rule_versions");
}

/** Get aggregate finding statistics. */
export async function getStats(): Promise<FindingStats> {
  return invoke<FindingStats>("get_stats");
}

/** Alert from the API. */
export interface AlertEntry {
  id: string;
  type: string;
  severity: string;
  title: string;
  status: string;
  createdAt: string;
}

/** Alert statistics. */
export interface AlertStats {
  total: number;
  open: number;
  critical: number;
}

/** Get alerts from the cloud API. */
export async function getAlerts(): Promise<AlertEntry[]> {
  return invoke<AlertEntry[]>("get_alerts");
}

/** Get alert statistics from the cloud API. */
export async function getAlertStats(): Promise<AlertStats> {
  return invoke<AlertStats>("get_alert_stats");
}

/** Get the current user's subscription summary. */
export async function getSubscription(): Promise<{
  subscription: SubscriptionSummary;
  usage: UsageSummary;
}> {
  return invoke<{ subscription: SubscriptionSummary; usage: UsageSummary }>(
    "get_subscription",
  );
}
