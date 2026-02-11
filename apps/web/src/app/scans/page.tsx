"use client";

import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ScanForm } from "@/components/scan-form";
import { useScans } from "@/lib/hooks/use-scans";
import { Clock, ExternalLink, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

const statusColors: Record<string, string> = {
  completed: "bg-green-600 text-white border-green-600",
  running: "bg-blue-500 text-white border-blue-500",
  pending: "bg-yellow-500 text-black border-yellow-500",
  failed: "bg-red-600 text-white border-red-600",
};

function ScanListSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <Card key={i}>
          <CardContent className="flex items-center justify-between p-4">
            <div className="space-y-2">
              <Skeleton className="h-5 w-64" />
              <Skeleton className="h-3 w-40" />
            </div>
            <Skeleton className="h-6 w-20" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export default function ScansPage() {
  const { scans, isLoading, error, refetch } = useScans();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Scans</h1>
        <p className="text-muted-foreground">
          Track every scan across your attack surface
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

      {error && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span>Using cached data.</span>
          <Button variant="ghost" size="sm" onClick={refetch}>
            <RefreshCw className="mr-1 h-3 w-3" />
            Retry
          </Button>
        </div>
      )}

      {isLoading ? (
        <ScanListSkeleton />
      ) : (
        <div className="space-y-3">
          {scans.map((scan) => (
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
                    {scan.status === "completed" && scan.findingsCount > 0 && (
                      <span className="text-xs text-muted-foreground">
                        {scan.findingsCount} findings
                      </span>
                    )}
                    <Badge className={statusColors[scan.status] ?? ""}>
                      {scan.status}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
          {scans.length === 0 && (
            <p className="py-8 text-center text-muted-foreground">
              No scans yet. Submit a repository URL above to get started.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
