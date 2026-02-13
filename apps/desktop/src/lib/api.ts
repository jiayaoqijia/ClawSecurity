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

/** Protection status from Rust backend. */
export interface ProtectionStatus {
  mode: string;
  monitors_running: string[];
  started_at: string | null;
  events_today: number;
  threats_blocked_today: number;
}

/** A local alert from SQLite. */
export interface LocalAlert {
  id: string;
  event_type: string;
  severity: string;
  source: string;
  title: string;
  description: string | null;
  pid: number | null;
  process_name: string | null;
  file_path: string | null;
  remote_addr: string | null;
  risk_score: number | null;
  action_taken: string | null;
  acknowledged: boolean;
  created_at: string;
}

/** A quarantine log entry. */
export interface QuarantineEntryLocal {
  id: number;
  pid: number;
  process_name: string;
  cmdline: string;
  reason: string;
  action: string;
  timestamp: string;
  released: boolean;
}

/** A stored monitor event. */
export interface StoredEvent {
  id: number;
  event_json: string;
  severity: string;
  source: string;
  created_at: string;
}

/** Get the current protection status. */
export async function getProtectionStatus(): Promise<ProtectionStatus> {
  return invoke<ProtectionStatus>("get_protection_status");
}

/** Set the protection mode. */
export async function setProtectionMode(mode: string): Promise<string> {
  return invoke<string>("set_protection_mode", { mode });
}

/** Get local alerts from the database. */
export async function getLocalAlerts(limit?: number, severity?: string): Promise<LocalAlert[]> {
  return invoke<LocalAlert[]>("get_local_alerts", { limit: limit ?? 100, severity: severity ?? null });
}

/** Acknowledge a local alert. */
export async function acknowledgeLocalAlert(alertId: string): Promise<string> {
  return invoke<string>("acknowledge_local_alert", { alertId });
}

/** Get quarantine log entries. */
export async function getQuarantineLogLocal(limit?: number): Promise<QuarantineEntryLocal[]> {
  return invoke<QuarantineEntryLocal[]>("get_quarantine_log_cmd", { limit: limit ?? 50 });
}

/** Get live monitor events. */
export async function getLiveEvents(limit?: number): Promise<StoredEvent[]> {
  return invoke<StoredEvent[]>("get_live_events", { limit: limit ?? 200 });
}

/** A tracked process entry. */
export interface TrackedProcess {
  pid: number;
  ppid: number | null;
  name: string;
  cmdline: string;
  exe_path: string | null;
  start_time: string | null;
  cpu_usage: number | null;
  memory_bytes: number | null;
}

/** An outbound network connection. */
export interface OutboundConnection {
  pid: number;
  process_name: string;
  local_addr: string;
  local_port: number;
  remote_addr: string;
  remote_port: number;
  protocol: string;
  state: string;
  bytes_sent: number | null;
  bytes_received: number | null;
  timestamp: string;
}

/** A monitor event from the event bus. */
export interface MonitorEvent {
  id: number;
  event_type: string;
  severity: string;
  source: string;
  description: string;
  timestamp: string;
  pid: number | null;
  process_name: string | null;
}

/** Scan progress status. */
export interface ScanProgress {
  scan_id: string;
  status: string;
  progress: number;
  findings_count: number;
  started_at: string;
  completed_at: string | null;
}

/** Start monitoring with specified paths and PIDs. */
export async function startMonitoring(watchPaths: string[], trackedPids: number[]): Promise<string> {
  return invoke<string>("start_monitoring", { watchPaths, trackedPids });
}

/** Stop all monitoring. */
export async function stopMonitoring(): Promise<string> {
  return invoke<string>("stop_monitoring");
}

/** Release a quarantined process. */
export async function releaseQuarantined(entryId: number): Promise<string> {
  return invoke<string>("release_quarantined", { entryId });
}

/** Kill a quarantined process. */
export async function killQuarantined(entryId: number): Promise<string> {
  return invoke<string>("kill_quarantined", { entryId });
}

/** Get tracked processes. */
export async function getTrackedProcesses(): Promise<TrackedProcess[]> {
  return invoke<TrackedProcess[]>("get_tracked_processes");
}

/** Get outbound network connections. */
export async function getNetworkConnections(): Promise<OutboundConnection[]> {
  return invoke<OutboundConnection[]>("get_network_connections");
}

/** Run a full security scan on a target path. */
export async function runFullScan(targetPath: string): Promise<string> {
  return invoke<string>("run_full_scan", { targetPath });
}

/** Get scan progress by ID. */
export async function getScanProgress(scanId: string): Promise<ScanProgress> {
  return invoke<ScanProgress>("get_scan_progress", { scanId });
}
