import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SeverityBadge } from "@/components/severity-badge";
import { FileCode, MapPin } from "lucide-react";
import type { Finding } from "@/lib/mock-data";

interface FindingCardProps {
  finding: Finding;
}

export function FindingCard({ finding }: FindingCardProps) {
  return (
    <Card className="transition-colors hover:bg-muted/50">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-sm font-medium leading-tight">
            {finding.title}
          </CardTitle>
          <SeverityBadge severity={finding.severity} />
        </div>
      </CardHeader>
      <CardContent>
        <p className="mb-2 text-xs text-muted-foreground">
          {finding.description}
        </p>
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <FileCode className="h-3 w-3" />
            {finding.file}
          </span>
          <span className="flex items-center gap-1">
            <MapPin className="h-3 w-3" />
            Line {finding.line}
          </span>
          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">
            {finding.engine}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
