import { useEffect, useCallback } from "react";
import { useAppStore } from "@/lib/store";
import { getProtectionStatus, setProtectionMode, getLiveEvents } from "@/lib/api";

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

  const loadData = useCallback(async () => {
    try {
      const [s, e] = await Promise.all([getProtectionStatus(), getLiveEvents()]);
      setStatus(s);
      setEvents(e);
    } catch {
      // Backend not available yet
    }
  }, [setStatus, setEvents]);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 3000);
    return () => clearInterval(interval);
  }, [loadData]);

  async function cycleMode() {
    const next = nextMode[status.mode] ?? "disabled";
    try {
      await setProtectionMode(next);
      setStatus({ ...status, mode: next });
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-zinc-100">Live Monitor</h1>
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

      <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
        <h2 className="mb-3 text-sm font-medium text-zinc-300">Live Event Feed</h2>
        <div className="max-h-96 overflow-y-auto space-y-1">
          {events.map((event) => (
            <EventRow key={event.id} event={event} />
          ))}
          {events.length === 0 && (
            <p className="text-sm text-zinc-500">No events yet. Start monitoring to see activity.</p>
          )}
        </div>
      </div>
    </div>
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

function EventRow({ event }: { event: { id: number; event_json: string; severity: string; source: string; created_at: string } }) {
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
