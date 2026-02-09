import { useAppStore, getFilteredFindings, type SeverityFilter, type SourceFilter } from "@/lib/store";
import { FindingCard } from "@/components/FindingCard";
import { dismissFinding } from "@/lib/api";

const severityOptions: SeverityFilter[] = ["all", "critical", "high", "medium", "low"];
const sourceOptions: SourceFilter[] = ["all", "watcher", "process", "network", "skill"];

export function Findings() {
  const state = useAppStore();
  const filtered = getFilteredFindings(state);

  const handleDismiss = async (id: string) => {
    try {
      await dismissFinding(id);
      state.setFindings(
        state.findings.map((f) =>
          f.id === id ? { ...f, dismissed: true } : f,
        ),
      );
    } catch {
      // TODO: Show error toast
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-zinc-100">Findings</h1>
        <span className="text-sm text-zinc-500">
          {filtered.length} of {state.findings.length}
        </span>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <label className="text-xs text-zinc-400">Severity:</label>
          <select
            value={state.severityFilter}
            onChange={(e) =>
              state.setSeverityFilter(e.target.value as SeverityFilter)
            }
            className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-sm text-zinc-200"
          >
            {severityOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt === "all" ? "All" : opt.charAt(0).toUpperCase() + opt.slice(1)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs text-zinc-400">Source:</label>
          <select
            value={state.sourceFilter}
            onChange={(e) =>
              state.setSourceFilter(e.target.value as SourceFilter)
            }
            className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-sm text-zinc-200"
          >
            {sourceOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt === "all" ? "All" : opt.charAt(0).toUpperCase() + opt.slice(1)}
              </option>
            ))}
          </select>
        </div>

        <label className="flex items-center gap-1.5 text-xs text-zinc-400">
          <input
            type="checkbox"
            checked={state.showDismissed}
            onChange={(e) => state.setShowDismissed(e.target.checked)}
            className="rounded border-zinc-600"
          />
          Show dismissed
        </label>
      </div>

      {/* Finding list */}
      <div className="space-y-2">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-zinc-500">
            No findings match the current filters.
          </div>
        ) : (
          filtered.map((finding) => (
            <FindingCard
              key={finding.id}
              finding={finding}
              onDismiss={handleDismiss}
            />
          ))
        )}
      </div>
    </div>
  );
}
