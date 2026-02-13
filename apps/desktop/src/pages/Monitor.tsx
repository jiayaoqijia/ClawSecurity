import { useEffect, useCallback } from "react";
import { event } from "@tauri-apps/api";
import { useAppStore } from "@/lib/store";
import {
  getProtectionStatus,
  setProtectionMode,
  getLiveEvents,
  getTrackedProcesses,
  getNetworkConnections,
  startMonitoring,
  stopMonitoring,
} from "@/lib/api";
import type { StoredEvent, TrackedProcess, OutboundConnection } from "@/lib/api";

const modeColors: Record<string, string> = {
  active: "text-green-500",
  paused: "text-yellow-500",
  disabled: "text-zinc-500",
};

const modeBgColors: Record<string, string> = {
  active: "bg-green-600 hover:bg-green-700",
  paused: "bg-yellow-600 hover:bg-yellow-700",
  disabled: "bg-zinc-600 hover:bg-zinc-700",
};

const nextMode: Record<string, string> = {
  disabled: "active",
  active: "paused",
  paused: "disabled",
};

const severityDotColors: Record<string, string> = {
  critical: "bg-red-500",
  threat: "bg-orange-500",
  warning: "bg-yellow-500",
  info: "bg-zinc-500",
};

export function Monitor() {
  const status = useAppStore((s) => s.protectionStatus);
  const setStatus = useAppStore((s) => s.setProtectionStatus);
  const events = useAppStore((s) => s.liveEvents);
  const setEvents = useAppStore((s) => s.setLiveEvents);
  const processes = useAppStore((s) => s.trackedProcesses);
  const setProcesses = useAppStore((s) => s.setTrackedProcesses);
  const connections = useAppStore((s) => s.networkConnections);
  const setConnections = useAppStore((s) => s.setNetworkConnections);

  const loadData = useCallback(async () => {
    try {
      const [s, e, p, c] = await Promise.all([
        getProtectionStatus(),
        getLiveEvents(),
        getTrackedProcesses(),
        getNetworkConnections(),
      ]);
      setStatus(s);
      setEvents(e);
      setProcesses(p);
      setConnections(c);
    } catch {
      // Backend not available yet
    }
  }, [setStatus, setEvents, setProcesses, setConnections]);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 2000);
    return () => clearInterval(interval);
  }, [loadData]);

  // Subscribe to real-time monitor events from the Rust backend
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    event.listen<StoredEvent>("clawsec://monitor-event", (ev) => {
      useAppStore.setState((state) => ({
        liveEvents: [ev.payload, ...state.liveEvents].slice(0, 200),
      }));
    }).then((fn) => { unlisten = fn; }).catch(() => {});
    return () => { unlisten?.(); };
  }, []);

  async function cycleMode() {
    const next = nextMode[status.mode] ?? "disabled";
    try {
      if (next === "active") {
        // Start monitoring — spawns the background monitor loop
        await startMonitoring([], []);
      } else if (next === "paused") {
        // Stop the loop, then set mode to paused (stopMonitoring sets to disabled)
        await stopMonitoring();
        await setProtectionMode("paused");
      } else {
        // disabled — stop monitoring entirely
        await stopMonitoring();
      }
      setStatus({ ...status, mode: next });
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold text-zinc-100">Live Monitor</h1>
          <ProtectionShield mode={status.mode} />
        </div>
        <button
          onClick={cycleMode}
          className={`rounded-md px-3 py-1.5 text-sm font-medium text-white transition-colors ${modeBgColors[status.mode] ?? "bg-zinc-600"}`}
        >
          {status.mode.charAt(0).toUpperCase() + status.mode.slice(1)}
        </button>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <StatCard label="Protection" value={status.mode} color={modeColors[status.mode] ?? "text-zinc-500"} />
        <StatCard label="Events Today" value={String(status.events_today)} color="text-zinc-100" />
        <StatCard label="Threats Blocked" value={String(status.threats_blocked_today)} color="text-red-400" />
        <StatCard label="Active Monitors" value={String(status.monitors_running.length)} color="text-zinc-100" />
      </div>

      <div className="grid grid-cols-2 gap-6">
        {/* Left: Live Event Feed */}
        <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
          <h2 className="mb-3 text-sm font-medium text-zinc-300">Live Event Feed</h2>
          <div className="max-h-96 overflow-y-auto space-y-1">
            {events.map((ev) => (
              <EventRow key={ev.id} event={ev} />
            ))}
            {events.length === 0 && (
              <p className="text-sm text-zinc-500">No events yet. Start monitoring to see activity.</p>
            )}
          </div>
        </div>

        {/* Right: Processes + Network */}
        <div className="space-y-6">
          <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
            <h2 className="mb-3 text-sm font-medium text-zinc-300">Tracked Processes</h2>
            <ProcessTable processes={processes} />
          </div>
          <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
            <h2 className="mb-3 text-sm font-medium text-zinc-300">Network Connections</h2>
            <ConnectionTable connections={connections} />
          </div>
        </div>
      </div>
    </div>
  );
}

function ProtectionShield({ mode }: { mode: string }) {
  const dotColor = mode === "active" ? "bg-green-500" : mode === "paused" ? "bg-yellow-500" : "bg-red-500";
  const pulse = mode === "active" ? "animate-pulse" : "";
  return (
    <span
      className={`inline-block h-3 w-3 rounded-full ${dotColor} ${pulse}`}
      title={`Protection: ${mode}`}
    />
  );
}

function StatCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
      <p className="text-xs text-zinc-400">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${color}`}>{value}</p>
    </div>
  );
}

function EventRow({ event }: { event: StoredEvent }) {
  const dotColor = severityDotColors[event.severity] ?? "bg-zinc-500";
  let description = event.source;
  try {
    const parsed = JSON.parse(event.event_json);
    if (parsed.description) description = parsed.description;
    else if (parsed.action) description = `${parsed.action} ${parsed.target ?? ""}`.trim();
  } catch {
    // use source as fallback
  }

  const time = new Date(event.created_at).toLocaleTimeString();

  return (
    <div className="flex items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-zinc-800/50">
      <span className="text-xs text-zinc-500">{time}</span>
      <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
      <span className="text-xs text-zinc-400">{event.source}</span>
      <span className="flex-1 truncate text-zinc-300">{description}</span>
    </div>
  );
}

function ProcessTable({ processes }: { processes: TrackedProcess[] }) {
  if (processes.length === 0) {
    return <p className="text-sm text-zinc-500">No tracked processes.</p>;
  }
  return (
    <div className="max-h-48 overflow-y-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-zinc-500">
            <th className="pb-1 pr-3">PID</th>
            <th className="pb-1 pr-3">Name</th>
            <th className="pb-1 pr-3">Risk</th>
            <th className="pb-1">Status</th>
          </tr>
        </thead>
        <tbody>
          {processes.map((p) => (
            <tr key={p.pid} className="border-t border-zinc-800/50">
              <td className="py-1 pr-3 font-mono text-zinc-400">{p.pid}</td>
              <td className="py-1 pr-3 text-zinc-300">{p.name}</td>
              <td className="py-1 pr-3">
                <span className={`text-xs font-medium ${p.risk_score >= 0.8 ? "text-red-400" : p.risk_score >= 0.5 ? "text-orange-400" : "text-green-400"}`}>
                  {p.risk_score.toFixed(2)}
                </span>
              </td>
              <td className="py-1 text-xs text-zinc-400">{p.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ConnectionTable({ connections }: { connections: OutboundConnection[] }) {
  if (connections.length === 0) {
    return <p className="text-sm text-zinc-500">No active connections.</p>;
  }
  return (
    <div className="max-h-48 overflow-y-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-zinc-500">
            <th className="pb-1 pr-3">Remote</th>
            <th className="pb-1 pr-3">Port</th>
            <th className="pb-1 pr-3">Proto</th>
            <th className="pb-1 pr-3">Sent</th>
            <th className="pb-1">Risk</th>
          </tr>
        </thead>
        <tbody>
          {connections.map((c, i) => (
            <tr key={`${c.remote_addr}:${c.port}-${i}`} className="border-t border-zinc-800/50">
              <td className="py-1 pr-3 font-mono text-zinc-300">{c.remote_addr}</td>
              <td className="py-1 pr-3 text-zinc-400">{c.port}</td>
              <td className="py-1 pr-3 text-xs text-zinc-400">{c.protocol}</td>
              <td className="py-1 pr-3 text-xs text-zinc-400">{formatBytes(c.bytes_sent)}</td>
              <td className="py-1">
                <span className={`text-xs font-medium ${c.risk_score >= 0.8 ? "text-red-400" : c.risk_score >= 0.5 ? "text-orange-400" : "text-green-400"}`}>
                  {c.risk_score.toFixed(2)}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}
