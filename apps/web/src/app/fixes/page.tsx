import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SeverityBadge } from "@/components/severity-badge";
import { mockFindings, mockFix } from "@/lib/mock-data";
import { Wrench } from "lucide-react";

export default function FixesPage() {
  const finding = mockFindings.find((f) => f.id === mockFix.findingId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Fixes</h1>
        <p className="text-muted-foreground">
          Generated patches and remediation
        </p>
      </div>

      <Link href={`/fix/${mockFix.id}`}>
        <Card className="transition-colors hover:bg-muted/50">
          <CardContent className="flex items-center justify-between p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                <Wrench className="h-5 w-5 text-primary" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{mockFix.title}</span>
                  {finding && (
                    <SeverityBadge severity={finding.severity} />
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {mockFix.locCount} LOC &middot; ${mockFix.price.toFixed(2)}
                </p>
              </div>
            </div>
            <Badge variant="outline">{mockFix.status}</Badge>
          </CardContent>
        </Card>
      </Link>

      <Card>
        <CardHeader>
          <CardTitle className="text-muted-foreground">
            More fixes will appear here as scans complete
          </CardTitle>
        </CardHeader>
      </Card>
    </div>
  );
}
