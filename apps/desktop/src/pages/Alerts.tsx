import { useEffect, useState, useCallback } from "react";
import { useAppStore } from "@/lib/store";
import { getLocalAlerts, acknowledgeLocalAlert } from "@/lib/api";
import type { LocalAlert } from "@/lib/api";

type AlertSeverityFilter = "all" | "critical" | "threat" | "warning" | "info";

const severityBadgeColors: Record<string, string> = {
  critical: "bg-red-600 text-white",
  threat: "bg-orange-500 text-white",
  warning: "bg-yellow-500 text-zinc-900",
  info: "bg-zinc-600 text-white",
};

export function Alerts() {
  const localAlerts = useAppStore((s) => s.localAlerts);
  const setLocalAlerts = useAppStore((s) => s.setLocalAlerts);
  const [filter, setFilter] = useState<AlertSeverityFilter>("all");

  const loadAlerts = useCallback(async () => {
    try {
      const alerts = await getLocalAlerts();
      setLocalAlerts(alerts);
    } catch {
      // Backend not available
    }
  }, [setLocalAlerts]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const filteredAlerts = filter === "all"
    ? localAlerts
    : localAlerts.filter((a) => a.severity === filter);

  const criticalCount = localAlerts.filter((a) => a.severity === "critical").length;
  const threatCount = localAlerts.filter((a) => a.severity === "threat").length;
  const warningCount = localAlerts.filter((a) => a.severity === "warning").length;
  const infoCount = localAlerts.filter((a) => a.severity === "info").length;

  async function handleAcknowledge(alertId: string) {
    try {
      await acknowledgeLocalAlert(alertId);
      setLocalAlerts(localAlerts.map((a) => a.id === alertId ? { ...a, acknowledged: true } : a));
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-zinc-100">Alerts</h1>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as AlertSeverityFilter)}
          className="rounded-md border border-zinc-700 bg-zinc-800 px-2 py-1 text-sm text-zinc-200"
        >
          <option value="all">All</option>
          <option value="critical">Critical</option>
          <option value="threat">Threat</option>
          <option value="warning">Warning</option>
          <option value="info">Info</option>
        </select>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <CountCard label="Critical" count={criticalCount} color="text-red-400" bg="bg-red-950/50" />
        <CountCard label="Threat" count={threatCount} color="text-orange-400" bg="bg-orange-950/50" />
        <CountCard label="Warning" count={warningCount} color="text-yellow-400" bg="bg-yellow-950/50" />
        <CountCard label="Info" count={infoCount} color="text-zinc-400" bg="bg-zinc-800" />
      </div>

      <div className="space-y-2">
        {filteredAlerts.map((alert) => (
          <AlertCard key={alert.id} alert={alert} onAcknowledge={handleAcknowledge} />
        ))}
        {filteredAlerts.length === 0 && (
          <p className="text-sm text-zinc-500">No alerts match the current filter.</p>
        )}
      </div>
    </div>
  );
}

function CountCard({ label, count, color, bg }: { label: string; count: number; color: string; bg: string }) {
  return (
    <div className={`rounded-lg border border-zinc-800 ${bg} p-4`}>
      <p className="text-xs text-zinc-400">{label}</p>
      <p className={`mt-1 text-3xl font-bold ${color}`}>{count}</p>
    </div>
  );
}

function AlertCard({ alert, onAcknowledge }: { alert: LocalAlert; onAcknowledge: (id: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const badgeColor = severityBadgeColors[alert.severity] ?? "bg-zinc-600 text-white";
  const time = new Date(alert.created_at).toLocaleString();

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
      <div className="flex items-start gap-3">
        <span className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-medium ${badgeColor}`}>
          {alert.severity.toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-zinc-100">{alert.title}</p>
          {alert.description && (
            <p className="mt-0.5 truncate text-xs text-zinc-400">{alert.description}</p>
          )}
          <div className="mt-1 flex items-center gap-3 text-xs text-zinc-500">
            <span>{alert.source}</span>
            <span>{time}</span>
            {alert.action_taken && <span>Action: {alert.action_taken}</span>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={() => setExpanded(!expanded)}
            className="rounded-md border border-zinc-700 px-2 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            {expanded ? "Hide" : "Details"}
          </button>
          {!alert.acknowledged && (
            <button
              onClick={() => onAcknowledge(alert.id)}
              className="rounded-md border border-zinc-700 px-2 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
            >
              Acknowledge
            </button>
          )}
          {alert.acknowledged && (
            <span className="text-xs text-green-500">Acknowledged</span>
          )}
        </div>
      </div>

      {expanded && (
        <div className="mt-3 border-t border-zinc-800 pt-3">
          <div className="grid grid-cols-2 gap-2 text-xs">
            {alert.description && (
              <div className="col-span-2">
                <span className="text-zinc-500">Description:</span>
                <p className="mt-0.5 text-zinc-300">{alert.description}</p>
              </div>
            )}
            {alert.pid !== null && (
              <div>
                <span className="text-zinc-500">PID:</span>{" "}
                <span className="font-mono text-zinc-300">{alert.pid}</span>
              </div>
            )}
            {alert.process_name && (
              <div>
                <span className="text-zinc-500">Process:</span>{" "}
                <span className="text-zinc-300">{alert.process_name}</span>
              </div>
            )}
            {alert.file_path && (
              <div className="col-span-2">
                <span className="text-zinc-500">File:</span>{" "}
                <span className="font-mono text-zinc-300">{alert.file_path}</span>
              </div>
            )}
            {alert.remote_addr && (
              <div>
                <span className="text-zinc-500">Remote:</span>{" "}
                <span className="font-mono text-zinc-300">{alert.remote_addr}</span>
              </div>
            )}
            {alert.risk_score !== null && (
              <div>
                <span className="text-zinc-500">Risk Score:</span>{" "}
                <span className={`font-medium ${alert.risk_score >= 0.8 ? "text-red-400" : alert.risk_score >= 0.5 ? "text-orange-400" : "text-green-400"}`}>
                  {alert.risk_score.toFixed(2)}
                </span>
              </div>
            )}
            <div>
              <span className="text-zinc-500">Event Type:</span>{" "}
              <span className="text-zinc-300">{alert.event_type}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
