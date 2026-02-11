"use client";

import { useEffect, useState } from "react";
import { ScanSearch, AlertTriangle, Wrench, Radar } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/stat-card";
import { FindingCard } from "@/components/finding-card";
import { ScanForm } from "@/components/scan-form";
import { HealthScore } from "@/components/health-score";
import { OWASPRadar } from "@/components/charts/owasp-radar";
import {
  getDashboardStats,
  getScans,
  getScanFindings,
  type DashboardStats,
} from "@/lib/api";
import type { Finding } from "@/lib/types";

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Your complete security posture at a glance
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardHeader className="pb-2">
              <Skeleton className="h-4 w-24" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-16" />
              <Skeleton className="mt-1 h-3 w-32" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <Skeleton className="h-5 w-40" />
          </CardHeader>
          <CardContent>
            <Skeleton className="mx-auto h-[200px] w-[200px] rounded-full" />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <Skeleton className="h-5 w-24" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="py-12 text-center">
      <ScanSearch className="mx-auto h-12 w-12 text-muted-foreground" />
      <h3 className="mt-4 text-lg font-semibold">No scans yet</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Submit a repository URL above to run your first security scan.
      </p>
    </div>
  );
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentFindings, setRecentFindings] = useState<Finding[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      try {
        const [dashStats, scans] = await Promise.all([
          getDashboardStats(),
          getScans(),
        ]);
        setStats(dashStats);

        // Get findings from the most recent completed scan
        const completed = scans
          .filter((s) => s.status === "completed" && s.findingsCount > 0)
          .sort(
            (a, b) =>
              new Date(b.createdAt).getTime() -
              new Date(a.createdAt).getTime(),
          );

        if (completed.length > 0) {
          const findings = await getScanFindings(completed[0].id, { limit: 5 });
          setRecentFindings(
            findings.map((f) => ({
              id: f.id,
              title: f.title,
              severity: f.severity as Finding["severity"],
              file: f.filePath,
              line: f.lineNumber,
              engine: f.engine,
              owasp: f.owaspCategory ?? "",
              description: f.description,
            })),
          );
        }
      } catch {
        // On error, show empty state
        setStats({ totalScans: 0, criticalFindings: 0, fixesApplied: 0, healthScore: 100 });
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, []);

  if (isLoading || !stats) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Your complete security posture at a glance
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Scans"
          value={stats.totalScans}
          icon={ScanSearch}
        />
        <StatCard
          title="Active Threats"
          value={stats.criticalFindings}
          icon={AlertTriangle}
          iconClassName="text-severity-critical"
        />
        <StatCard
          title="Fixes Applied"
          value={stats.fixesApplied}
          icon={Wrench}
        />
        <StatCard
          title="Security Posture"
          value={`${stats.healthScore}/100`}
          icon={Radar}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Security Posture Score</CardTitle>
          </CardHeader>
          <CardContent>
            <HealthScore score={stats.healthScore} />
            <p className="mt-2 text-center text-sm text-muted-foreground">
              {stats.healthScore >= 80
                ? "Good standing"
                : stats.healthScore >= 60
                  ? "Needs attention"
                  : "Critical issues detected"}
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Quick Scan</CardTitle>
          </CardHeader>
          <CardContent>
            <ScanForm />
            <p className="mt-3 text-xs text-muted-foreground">
              Enter a repository URL to start a free security scan. Results
              typically available within 2-5 minutes.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Radar className="h-5 w-5" />
            OWASP Top 10 Coverage
          </CardTitle>
        </CardHeader>
        <CardContent>
          <OWASPRadar />
        </CardContent>
      </Card>

      <div>
        <h2 className="mb-4 text-xl font-semibold">Recent Findings</h2>
        {recentFindings.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {recentFindings.map((finding) => (
              <FindingCard key={finding.id} finding={finding} />
            ))}
          </div>
        ) : (
          <EmptyState />
        )}
      </div>
    </div>
  );
}
