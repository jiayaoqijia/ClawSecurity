import { useAppStore } from "@/lib/store";
import { startWatching, stopWatching, syncToCloud } from "@/lib/api";
import { useState } from "react";

export function Settings() {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const syncStatus = useAppStore((s) => s.syncStatus);
  const setSyncStatus = useAppStore((s) => s.setSyncStatus);
  const [newPath, setNewPath] = useState("");

  const addWatchPath = () => {
    if (newPath.trim()) {
      updateSettings({ watchPaths: [...settings.watchPaths, newPath.trim()] });
      setNewPath("");
    }
  };

  const removeWatchPath = (index: number) => {
    const updated = settings.watchPaths.filter((_, i) => i !== index);
    updateSettings({ watchPaths: updated });
  };

  const handleStartWatching = async () => {
    try {
      await startWatching(settings.watchPaths);
    } catch {
      // TODO: Show error toast
    }
  };

  const handleStopWatching = async () => {
    try {
      await stopWatching();
    } catch {
      // TODO: Show error toast
    }
  };

  const handleSync = async () => {
    try {
      setSyncStatus({ isSyncing: true });
      await syncToCloud();
    } catch {
      // TODO: Show error toast
    } finally {
      setSyncStatus({ isSyncing: false });
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-xl font-semibold text-zinc-100">Settings</h1>

      {/* Watch Paths */}
      <section className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
        <h2 className="mb-3 text-sm font-medium text-zinc-200">Watch Paths</h2>
        <div className="space-y-2">
          {settings.watchPaths.map((path, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="flex-1 rounded bg-zinc-800 px-3 py-1.5 font-mono text-sm text-zinc-300">
                {path}
              </span>
              <button
                onClick={() => removeWatchPath(i)}
                className="rounded px-2 py-1 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-red-400"
              >
                Remove
              </button>
            </div>
          ))}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newPath}
              onChange={(e) => setNewPath(e.target.value)}
              placeholder="/path/to/project"
              className="flex-1 rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200 placeholder:text-zinc-600"
              onKeyDown={(e) => e.key === "Enter" && addWatchPath()}
            />
            <button
              onClick={addWatchPath}
              className="rounded bg-emerald-700 px-3 py-1.5 text-sm text-white hover:bg-emerald-600"
            >
              Add
            </button>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <button
            onClick={handleStartWatching}
            className="rounded bg-emerald-700 px-3 py-1.5 text-sm text-white hover:bg-emerald-600"
          >
            Start Watching
          </button>
          <button
            onClick={handleStopWatching}
            className="rounded bg-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-600"
          >
            Stop
          </button>
        </div>
      </section>

      {/* Cloud Sync */}
      <section className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
        <h2 className="mb-3 text-sm font-medium text-zinc-200">Cloud Sync</h2>
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-zinc-300">
              <input
                type="checkbox"
                checked={settings.autoSync}
                onChange={(e) => updateSettings({ autoSync: e.target.checked })}
                className="rounded border-zinc-600"
              />
              Auto-sync findings
            </label>
          </div>
          <div>
            <label className="block text-xs text-zinc-400">API Key</label>
            <input
              type="password"
              value={settings.apiKey}
              onChange={(e) => updateSettings({ apiKey: e.target.value })}
              placeholder="clawsec_..."
              className="mt-1 w-full rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200 placeholder:text-zinc-600"
            />
          </div>
          <button
            onClick={handleSync}
            disabled={syncStatus.isSyncing}
            className="rounded bg-blue-700 px-3 py-1.5 text-sm text-white hover:bg-blue-600 disabled:opacity-50"
          >
            {syncStatus.isSyncing ? "Syncing..." : "Sync Now"}
          </button>
        </div>
      </section>

      {/* Monitoring Thresholds */}
      <section className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
        <h2 className="mb-3 text-sm font-medium text-zinc-200">Monitoring</h2>
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-zinc-400">
              Scan interval (seconds)
            </label>
            <input
              type="number"
              value={settings.scanIntervalSecs}
              onChange={(e) =>
                updateSettings({ scanIntervalSecs: Number(e.target.value) })
              }
              min={10}
              max={3600}
              className="mt-1 w-32 rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400">
              Block threshold (0.0 - 1.0)
            </label>
            <input
              type="number"
              value={settings.blockThreshold}
              onChange={(e) =>
                updateSettings({ blockThreshold: Number(e.target.value) })
              }
              min={0}
              max={1}
              step={0.1}
              className="mt-1 w-32 rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200"
            />
          </div>
        </div>
      </section>

      {/* Notifications */}
      <section className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
        <h2 className="mb-3 text-sm font-medium text-zinc-200">Notifications</h2>
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={settings.notifyOnCritical}
              onChange={(e) =>
                updateSettings({ notifyOnCritical: e.target.checked })
              }
              className="rounded border-zinc-600"
            />
            Notify on critical findings
          </label>
          <label className="flex items-center gap-2 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={settings.notifyOnHigh}
              onChange={(e) =>
                updateSettings({ notifyOnHigh: e.target.checked })
              }
              className="rounded border-zinc-600"
            />
            Notify on high severity findings
          </label>
        </div>
      </section>
    </div>
  );
}
