import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Severity } from "@/lib/mock-data";

const severityConfig: Record<
  Severity,
  { label: string; className: string }
> = {
  critical: {
    label: "Critical",
    className: "bg-red-600 text-white hover:bg-red-600/80 border-red-600",
  },
  high: {
    label: "High",
    className:
      "bg-orange-500 text-white hover:bg-orange-500/80 border-orange-500",
  },
  medium: {
    label: "Medium",
    className:
      "bg-yellow-500 text-black hover:bg-yellow-500/80 border-yellow-500",
  },
  low: {
    label: "Low",
    className: "bg-blue-400 text-white hover:bg-blue-400/80 border-blue-400",
  },
};

interface SeverityBadgeProps {
  severity: Severity;
  className?: string;
}

export function SeverityBadge({ severity, className }: SeverityBadgeProps) {
  const config = severityConfig[severity];
  return (
    <Badge className={cn(config.className, className)}>{config.label}</Badge>
  );
}
