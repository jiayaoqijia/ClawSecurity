import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScanForm } from "@/components/scan-form";
import { mockScans } from "@/lib/mock-data";
import { Clock, ExternalLink } from "lucide-react";

const statusColors: Record<string, string> = {
  completed: "bg-green-600 text-white border-green-600",
  running: "bg-blue-500 text-white border-blue-500",
  pending: "bg-yellow-500 text-black border-yellow-500",
  failed: "bg-red-600 text-white border-red-600",
};

export default function ScansPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Scans</h1>
        <p className="text-muted-foreground">
          View and manage your security scans
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New Scan</CardTitle>
        </CardHeader>
        <CardContent>
          <ScanForm />
        </CardContent>
      </Card>

      <div className="space-y-3">
        {mockScans.map((scan) => (
          <Link key={scan.id} href={`/scan/${scan.id}`}>
            <Card className="transition-colors hover:bg-muted/50">
              <CardContent className="flex items-center justify-between p-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{scan.repoUrl}</span>
                    <ExternalLink className="h-3 w-3 text-muted-foreground" />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {new Date(scan.createdAt).toLocaleString()}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {scan.status === "completed" && (
                    <div className="flex gap-1.5 text-xs">
                      {scan.criticalCount > 0 && (
                        <Badge className="bg-red-600 text-white border-red-600">
                          {scan.criticalCount} critical
                        </Badge>
                      )}
                      {scan.highCount > 0 && (
                        <Badge className="bg-orange-500 text-white border-orange-500">
                          {scan.highCount} high
                        </Badge>
                      )}
                      {scan.mediumCount > 0 && (
                        <Badge className="bg-yellow-500 text-black border-yellow-500">
                          {scan.mediumCount} med
                        </Badge>
                      )}
                    </div>
                  )}
                  <Badge className={statusColors[scan.status]}>
                    {scan.status}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
