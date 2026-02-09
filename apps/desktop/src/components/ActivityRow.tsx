import type { ActivityLogEntry } from "@/lib/api";

interface ActivityRowProps {
  entry: ActivityLogEntry;
}

function getRiskColor(score: number | null): string {
  if (score === null) return "text-zinc-500";
  if (score >= 0.8) return "text-red-400";
  if (score >= 0.5) return "text-orange-400";
  if (score >= 0.3) return "text-yellow-400";
  return "text-green-400";
}

function getActionIcon(action: string): string {
  switch (action) {
    case "spawn":
      return "\u25B6";
    case "file_write":
      return "\u270E";
    case "network":
      return "\u21C6";
    case "exec":
      return "\u26A1";
    default:
      return "\u25CF";
  }
}

export function ActivityRow({ entry }: ActivityRowProps) {
  return (
    <tr className="border-b border-zinc-800 text-sm">
      <td className="whitespace-nowrap px-3 py-2 text-zinc-500">
        {entry.timestamp}
      </td>
      <td className="px-3 py-2 text-zinc-300">
        {entry.agent_name ?? "unknown"}
      </td>
      <td className="px-3 py-2 font-mono text-xs text-zinc-500">
        {entry.pid}
      </td>
      <td className="px-3 py-2">
        <span className="inline-flex items-center gap-1 text-zinc-300">
          <span>{getActionIcon(entry.action)}</span>
          {entry.action}
        </span>
      </td>
      <td className="max-w-xs truncate px-3 py-2 font-mono text-xs text-zinc-400">
        {entry.target}
      </td>
      <td className={`px-3 py-2 font-medium ${getRiskColor(entry.risk_score)}`}>
        {entry.risk_score !== null ? entry.risk_score.toFixed(2) : "-"}
      </td>
      <td className="px-3 py-2">
        {entry.blocked ? (
          <span className="rounded bg-red-900/50 px-1.5 py-0.5 text-xs text-red-400">
            BLOCKED
          </span>
        ) : (
          <span className="text-xs text-zinc-600">-</span>
        )}
      </td>
    </tr>
  );
}
