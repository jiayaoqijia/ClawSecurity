interface SeverityBadgeProps {
  severity: string;
}

const severityColors: Record<string, string> = {
  critical: "bg-red-600 text-white",
  high: "bg-orange-500 text-white",
  medium: "bg-yellow-500 text-zinc-900",
  low: "bg-blue-500 text-white",
};

export function SeverityBadge({ severity }: SeverityBadgeProps) {
  const color = severityColors[severity] ?? "bg-zinc-600 text-white";
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${color}`}
    >
      {severity.toUpperCase()}
    </span>
  );
}
