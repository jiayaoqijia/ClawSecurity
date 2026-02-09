import type { LocalFinding } from "@/lib/api";
import { SeverityBadge } from "./SeverityBadge";

interface FindingCardProps {
  finding: LocalFinding;
  onDismiss?: (id: string) => void;
}

export function FindingCard({ finding, onDismiss }: FindingCardProps) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <SeverityBadge severity={finding.severity} />
            <span className="text-xs text-zinc-500">{finding.engine}</span>
            <span className="text-xs text-zinc-600">{finding.rule_id}</span>
          </div>
          <h3 className="mt-1.5 text-sm font-medium text-zinc-100">
            {finding.title}
          </h3>
          {finding.description && (
            <p className="mt-1 text-xs text-zinc-400">{finding.description}</p>
          )}
          <div className="mt-2 flex items-center gap-3 text-xs text-zinc-500">
            <span className="font-mono">
              {finding.file_path}
              {finding.line_number != null && `:${finding.line_number}`}
            </span>
            <span className="rounded bg-zinc-800 px-1.5 py-0.5">
              {finding.source}
            </span>
            {finding.synced_at ? (
              <span className="text-green-600">synced</span>
            ) : (
              <span className="text-yellow-600">pending sync</span>
            )}
          </div>
        </div>
        {onDismiss && !finding.dismissed && (
          <button
            onClick={() => onDismiss(finding.id)}
            className="shrink-0 rounded px-2 py-1 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}
