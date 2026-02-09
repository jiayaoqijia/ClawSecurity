import { useAppStore } from "@/lib/store";
import { ActivityRow } from "@/components/ActivityRow";

export function Activity() {
  const activity = useAppStore((s) => s.activity);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-zinc-100">Agent Activity</h1>

      {activity.length === 0 ? (
        <div className="py-12 text-center text-sm text-zinc-500">
          No agent activity recorded yet.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-zinc-800">
          <table className="w-full text-left">
            <thead className="border-b border-zinc-800 bg-zinc-900 text-xs text-zinc-400">
              <tr>
                <th className="px-3 py-2 font-medium">Timestamp</th>
                <th className="px-3 py-2 font-medium">Agent</th>
                <th className="px-3 py-2 font-medium">PID</th>
                <th className="px-3 py-2 font-medium">Action</th>
                <th className="px-3 py-2 font-medium">Target</th>
                <th className="px-3 py-2 font-medium">Risk</th>
                <th className="px-3 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {activity.map((entry) => (
                <ActivityRow key={entry.id} entry={entry} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
