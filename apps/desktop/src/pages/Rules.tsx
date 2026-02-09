import { useAppStore } from "@/lib/store";
import { checkRuleUpdates } from "@/lib/api";
import { useState } from "react";

export function Rules() {
  const rules = useAppStore((s) => s.rules);
  const setRules = useAppStore((s) => s.setRules);
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateResult, setUpdateResult] = useState<string | null>(null);

  const handleCheckUpdates = async () => {
    try {
      setIsUpdating(true);
      setUpdateResult(null);
      const count = await checkRuleUpdates();
      setUpdateResult(
        count > 0 ? `Updated ${count} rule(s)` : "All rules are up to date",
      );
    } catch (err) {
      setUpdateResult(
        `Update failed: ${err instanceof Error ? err.message : "Unknown error"}`,
      );
    } finally {
      setIsUpdating(false);
    }
  };

  // Count rules by category prefix
  const categories = new Map<string, number>();
  for (const rule of rules) {
    const prefix = rule.rule_id.split("-")[0] ?? "other";
    categories.set(prefix, (categories.get(prefix) ?? 0) + 1);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-zinc-100">Security Rules</h1>
        <div className="flex items-center gap-3">
          {updateResult && (
            <span className="text-sm text-zinc-400">{updateResult}</span>
          )}
          <button
            onClick={handleCheckUpdates}
            disabled={isUpdating}
            className="rounded bg-emerald-700 px-3 py-1.5 text-sm text-white hover:bg-emerald-600 disabled:opacity-50"
          >
            {isUpdating ? "Checking..." : "Check for Updates"}
          </button>
        </div>
      </div>

      {/* Category summary */}
      {categories.size > 0 && (
        <div className="flex gap-3">
          {[...categories.entries()].map(([cat, count]) => (
            <div
              key={cat}
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-center"
            >
              <p className="text-lg font-bold text-zinc-100">{count}</p>
              <p className="text-xs text-zinc-400">{cat}</p>
            </div>
          ))}
          <div className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-center">
            <p className="text-lg font-bold text-emerald-400">{rules.length}</p>
            <p className="text-xs text-zinc-400">Total</p>
          </div>
        </div>
      )}

      {/* Rules table */}
      {rules.length === 0 ? (
        <div className="py-12 text-center text-sm text-zinc-500">
          No rules installed. Click "Check for Updates" to download rules.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-zinc-800">
          <table className="w-full text-left">
            <thead className="border-b border-zinc-800 bg-zinc-900 text-xs text-zinc-400">
              <tr>
                <th className="px-3 py-2 font-medium">Rule ID</th>
                <th className="px-3 py-2 font-medium">Version</th>
                <th className="px-3 py-2 font-medium">Updated At</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((rule) => (
                <tr
                  key={rule.rule_id}
                  className="border-b border-zinc-800 text-sm"
                >
                  <td className="px-3 py-2 font-mono text-zinc-200">
                    {rule.rule_id}
                  </td>
                  <td className="px-3 py-2 text-zinc-400">{rule.version}</td>
                  <td className="px-3 py-2 text-zinc-500">
                    {rule.updated_at ?? "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
