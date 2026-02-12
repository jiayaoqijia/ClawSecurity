import { useEffect, useCallback } from "react";
import { useAppStore } from "@/lib/store";
import { getQuarantineLogLocal, releaseQuarantined, killQuarantined } from "@/lib/api";

const actionColors: Record<string, string> = {
  suspended: "bg-yellow-500/20 text-yellow-400",
  killed: "bg-red-500/20 text-red-400",
  released: "bg-green-500/20 text-green-400",
};

function relativeTime(timestamp: string): string {
  const diff = Date.now() - new Date(timestamp).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function Quarantine() {
  const entries = useAppStore((s) => s.quarantineLog);
  const setEntries = useAppStore((s) => s.setQuarantineLog);

  const loadData = useCallback(async () => {
    try {
      const log = await getQuarantineLogLocal();
      setEntries(log);
    } catch {
      // Backend not available
    }
  }, [setEntries]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleRelease(entryId: number) {
    try {
      await releaseQuarantined(entryId);
      setEntries(entries.map((e) => e.id === entryId ? { ...e, released: true, action: "released" } : e));
    } catch {
      // ignore
    }
  }

  async function handleKill(entryId: number) {
    try {
      await killQuarantined(entryId);
      setEntries(entries.map((e) => e.id === entryId ? { ...e, action: "killed" } : e));
    } catch {
      // ignore
    }
  }

  const activeEntries = entries.filter((e) => !e.released && e.action !== "killed");
  const historyEntries = entries.filter((e) => e.released || e.action === "killed");

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold text-zinc-100">Quarantine</h1>

      <div className="rounded-lg border border-zinc-800 bg-zinc-900 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-zinc-800/50">
            <tr>
              <th className="px-4 py-2 text-left text-zinc-400">PID</th>
              <th className="px-4 py-2 text-left text-zinc-400">Process</th>
              <th className="px-4 py-2 text-left text-zinc-400">Reason</th>
              <th className="px-4 py-2 text-left text-zinc-400">Action</th>
              <th className="px-4 py-2 text-left text-zinc-400">Time</th>
              <th className="px-4 py-2 text-left text-zinc-400">Status</th>
              <th className="px-4 py-2 text-left text-zinc-400">Actions</th>
            </tr>
          </thead>
          <tbody>
            {activeEntries.map((entry) => {
              const actionColor = actionColors[entry.action] ?? "bg-zinc-500/20 text-zinc-400";
              return (
                <tr key={entry.id} className="border-t border-zinc-800">
                  <td className="px-4 py-2 font-mono text-zinc-300">{entry.pid}</td>
                  <td className="px-4 py-2 text-zinc-300">{entry.process_name}</td>
                  <td className="px-4 py-2 text-zinc-400">{entry.reason}</td>
                  <td className="px-4 py-2">
                    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${actionColor}`}>
                      {entry.action}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-zinc-500">{relativeTime(entry.timestamp)}</td>
                  <td className="px-4 py-2">
                    <span className="text-yellow-400">Active</span>
                  </td>
                  <td className="px-4 py-2">
                    {entry.action === "suspended" && (
                      <div className="flex gap-1">
                        <button
                          onClick={() => handleRelease(entry.id)}
                          className="rounded border border-green-700 px-2 py-0.5 text-xs text-green-400 hover:bg-green-900/30"
                        >
                          Resume
                        </button>
                        <button
                          onClick={() => handleKill(entry.id)}
                          className="rounded border border-red-700 px-2 py-0.5 text-xs text-red-400 hover:bg-red-900/30"
                        >
                          Kill
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {activeEntries.length === 0 && (
          <p className="p-4 text-sm text-zinc-500">No quarantined processes.</p>
        )}
      </div>

      {historyEntries.length > 0 && (
        <div>
          <h2 className="mb-3 text-sm font-medium text-zinc-400">History</h2>
          <div className="rounded-lg border border-zinc-800 bg-zinc-900 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-zinc-800/50">
                <tr>
                  <th className="px-4 py-2 text-left text-zinc-500">PID</th>
                  <th className="px-4 py-2 text-left text-zinc-500">Process</th>
                  <th className="px-4 py-2 text-left text-zinc-500">Reason</th>
                  <th className="px-4 py-2 text-left text-zinc-500">Action</th>
                  <th className="px-4 py-2 text-left text-zinc-500">Time</th>
                  <th className="px-4 py-2 text-left text-zinc-500">Status</th>
                </tr>
              </thead>
              <tbody>
                {historyEntries.map((entry) => {
                  const actionColor = actionColors[entry.action] ?? "bg-zinc-500/20 text-zinc-400";
                  return (
                    <tr key={entry.id} className="border-t border-zinc-800 opacity-60">
                      <td className="px-4 py-2 font-mono text-zinc-500">{entry.pid}</td>
                      <td className="px-4 py-2 text-zinc-500">{entry.process_name}</td>
                      <td className="px-4 py-2 text-zinc-600">{entry.reason}</td>
                      <td className="px-4 py-2">
                        <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${actionColor}`}>
                          {entry.action}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-zinc-600">{relativeTime(entry.timestamp)}</td>
                      <td className="px-4 py-2">
                        {entry.released ? (
                          <span className="text-green-400">Released</span>
                        ) : (
                          <span className="text-red-400">Killed</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
