import { create } from "zustand";
import type {
  LocalFinding,
  ActivityLogEntry,
  RuleVersion,
  FindingStats,
  ProtectionStatus,
  LocalAlert,
  QuarantineEntryLocal,
  StoredEvent,
  TrackedProcess,
  OutboundConnection,
} from "./api";
import type { SubscriptionSummary, UsageSummary } from "@clawsec/shared";

/** Alert data from the API. */
export interface AlertData {
  id: string;
  type: string;
  severity: string;
  title: string;
  status: string;
  createdAt: string;
}

/** Available pages in the desktop app. */
export type Page = "dashboard" | "monitor" | "alerts" | "findings" | "activity" | "quarantine" | "rules" | "settings";

/** Severity filter options. */
export type SeverityFilter = "all" | "critical" | "high" | "medium" | "low";

/** Source filter options. */
export type SourceFilter = "all" | "watcher" | "process" | "network" | "skill";

/** Application settings. */
export interface AppSettings {
  watchPaths: string[];
  autoSync: boolean;
  apiKey: string;
  scanIntervalSecs: number;
  blockThreshold: number;
  notifyOnCritical: boolean;
  notifyOnHigh: boolean;
}

/** Sync status. */
export interface SyncStatus {
  lastSyncAt: string | null;
  pendingCount: number;
  isConnected: boolean;
  isSyncing: boolean;
}

/** Application state. */
export interface AppState {
  // Navigation
  page: Page;
  setPage: (page: Page) => void;

  // Findings
  findings: LocalFinding[];
  setFindings: (findings: LocalFinding[]) => void;
  severityFilter: SeverityFilter;
  setSeverityFilter: (filter: SeverityFilter) => void;
  sourceFilter: SourceFilter;
  setSourceFilter: (filter: SourceFilter) => void;
  showDismissed: boolean;
  setShowDismissed: (show: boolean) => void;

  // Activity
  activity: ActivityLogEntry[];
  setActivity: (activity: ActivityLogEntry[]) => void;

  // Rules
  rules: RuleVersion[];
  setRules: (rules: RuleVersion[]) => void;

  // Stats
  stats: FindingStats;
  setStats: (stats: FindingStats) => void;

  // Settings
  settings: AppSettings;
  updateSettings: (settings: Partial<AppSettings>) => void;

  // Sync
  syncStatus: SyncStatus;
  setSyncStatus: (status: Partial<SyncStatus>) => void;

  // Subscription
  subscription: SubscriptionSummary | null;
  setSubscription: (sub: SubscriptionSummary | null) => void;
  usage: UsageSummary | null;
  setUsage: (usage: UsageSummary | null) => void;

  // Alerts
  alerts: AlertData[];
  setAlerts: (alerts: AlertData[]) => void;
  alertStats: { total: number; open: number; critical: number } | null;
  setAlertStats: (stats: { total: number; open: number; critical: number } | null) => void;

  // Scanning
  isScanning: boolean;
  setIsScanning: (scanning: boolean) => void;

  // Protection / Monitor
  protectionStatus: ProtectionStatus;
  setProtectionStatus: (s: ProtectionStatus) => void;
  localAlerts: LocalAlert[];
  setLocalAlerts: (a: LocalAlert[]) => void;
  quarantineLog: QuarantineEntryLocal[];
  setQuarantineLog: (q: QuarantineEntryLocal[]) => void;
  liveEvents: StoredEvent[];
  setLiveEvents: (e: StoredEvent[]) => void;
  trackedProcesses: TrackedProcess[];
  setTrackedProcesses: (p: TrackedProcess[]) => void;
  networkConnections: OutboundConnection[];
  setNetworkConnections: (c: OutboundConnection[]) => void;
}

const defaultStats: FindingStats = {
  critical: 0,
  high: 0,
  medium: 0,
  low: 0,
  total: 0,
  unsynced: 0,
};

const defaultSettings: AppSettings = {
  watchPaths: [],
  autoSync: true,
  apiKey: "",
  scanIntervalSecs: 60,
  blockThreshold: 0.8,
  notifyOnCritical: true,
  notifyOnHigh: true,
};

const defaultSyncStatus: SyncStatus = {
  lastSyncAt: null,
  pendingCount: 0,
  isConnected: false,
  isSyncing: false,
};

export const useAppStore = create<AppState>((set) => ({
  // Navigation
  page: "dashboard",
  setPage: (page) => set({ page }),

  // Findings
  findings: [],
  setFindings: (findings) => set({ findings }),
  severityFilter: "all",
  setSeverityFilter: (severityFilter) => set({ severityFilter }),
  sourceFilter: "all",
  setSourceFilter: (sourceFilter) => set({ sourceFilter }),
  showDismissed: false,
  setShowDismissed: (showDismissed) => set({ showDismissed }),

  // Activity
  activity: [],
  setActivity: (activity) => set({ activity }),

  // Rules
  rules: [],
  setRules: (rules) => set({ rules }),

  // Stats
  stats: defaultStats,
  setStats: (stats) => set({ stats }),

  // Settings
  settings: defaultSettings,
  updateSettings: (updates) =>
    set((state) => ({
      settings: { ...state.settings, ...updates },
    })),

  // Sync
  syncStatus: defaultSyncStatus,
  setSyncStatus: (updates) =>
    set((state) => ({
      syncStatus: { ...state.syncStatus, ...updates },
    })),

  // Subscription
  subscription: null,
  setSubscription: (subscription) => set({ subscription }),
  usage: null,
  setUsage: (usage) => set({ usage }),

  // Alerts
  alerts: [],
  setAlerts: (alerts) => set({ alerts }),
  alertStats: null,
  setAlertStats: (alertStats) => set({ alertStats }),

  // Scanning
  isScanning: false,
  setIsScanning: (isScanning) => set({ isScanning }),

  // Protection / Monitor
  protectionStatus: { mode: "disabled", monitors_running: [], started_at: null, events_today: 0, threats_blocked_today: 0 },
  setProtectionStatus: (protectionStatus) => set({ protectionStatus }),
  localAlerts: [],
  setLocalAlerts: (localAlerts) => set({ localAlerts }),
  quarantineLog: [],
  setQuarantineLog: (quarantineLog) => set({ quarantineLog }),
  liveEvents: [],
  setLiveEvents: (liveEvents) => set({ liveEvents }),
  trackedProcesses: [],
  setTrackedProcesses: (trackedProcesses) => set({ trackedProcesses }),
  networkConnections: [],
  setNetworkConnections: (networkConnections) => set({ networkConnections }),
}));

/** Get filtered findings from the store. */
export function getFilteredFindings(state: AppState): LocalFinding[] {
  let filtered = state.findings;

  if (!state.showDismissed) {
    filtered = filtered.filter((f) => !f.dismissed);
  }

  if (state.severityFilter !== "all") {
    filtered = filtered.filter((f) => f.severity === state.severityFilter);
  }

  if (state.sourceFilter !== "all") {
    filtered = filtered.filter((f) => f.source === state.sourceFilter);
  }

  return filtered;
}
