/** Category of alert detected by the monitoring system. */
export type AlertType =
  | "sensitive_data_leak"
  | "suspicious_command"
  | "unauthorized_access"
  | "policy_violation"
  | "anomalous_behavior"
  | "network_exfiltration";

/** Severity level for alerts. */
export type AlertSeverity = "critical" | "high" | "medium" | "low" | "info";

/** Lifecycle status of an alert. */
export type AlertStatus = "open" | "acknowledged" | "resolved" | "dismissed";

/** Where the alert originated from. */
export type AlertSource =
  | "dynamic_scan"
  | "static_scan"
  | "process_monitor"
  | "network_inspector"
  | "file_watcher"
  | "desktop_agent";

/** Types of I/O events captured from agent activity. */
export type IoEventType =
  | "stdin"
  | "stdout"
  | "stderr"
  | "file_read"
  | "file_write"
  | "network_request"
  | "network_response"
  | "command_exec";

/** An alert record as stored/returned by the API. */
export interface Alert {
  id: string;
  userId: string;
  type: AlertType;
  severity: AlertSeverity;
  status: AlertStatus;
  title: string;
  description: string;
  source: AlertSource;
  metadata: Record<string, unknown>;
  findingId: string | null;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Aggregated statistics about a user's alerts. */
export interface AlertStats {
  total: number;
  byStatus: Record<AlertStatus, number>;
  bySeverity: Record<AlertSeverity, number>;
  byType: Partial<Record<AlertType, number>>;
}

/** A captured I/O event from an agent. */
export interface IoEvent {
  id: string;
  userId: string;
  agentName: string;
  pid: number | null;
  eventType: IoEventType;
  content: string;
  contentHash: string;
  detections: SensitiveDataDetection[];
  alertId: string | null;
  source: string;
  createdAt: string;
}

/** A single sensitive data detection result. */
export interface SensitiveDataDetection {
  pattern: string;
  confidence: number;
  matchedText?: string;
}

/** Aggregated statistics about I/O events. */
export interface IoEventStats {
  totalEvents: number;
  eventsWithDetections: number;
  alertsGenerated: number;
  byEventType: Partial<Record<IoEventType, number>>;
}
