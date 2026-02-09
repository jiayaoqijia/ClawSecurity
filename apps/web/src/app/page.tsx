import { ScanSearch, AlertTriangle, Wrench, DollarSign, Radar } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/stat-card";
import { FindingCard } from "@/components/finding-card";
import { ScanForm } from "@/components/scan-form";
import { HealthScore } from "@/components/health-score";
import { OWASPRadar } from "@/components/charts/owasp-radar";
import { dashboardStats, mockFindings } from "@/lib/mock-data";

export default function DashboardPage() {
  const recentFindings = mockFindings.slice(0, 5);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Security overview for your projects
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Scans"
          value={dashboardStats.totalScans}
          description="+12 this week"
          icon={ScanSearch}
        />
        <StatCard
          title="Critical Findings"
          value={dashboardStats.criticalFindings}
          description="2 unresolved"
          icon={AlertTriangle}
          iconClassName="text-severity-critical"
        />
        <StatCard
          title="Fixes Applied"
          value={dashboardStats.fixesApplied}
          description="93% success rate"
          icon={Wrench}
        />
        <StatCard
          title="Cost Savings"
          value={`$${dashboardStats.costSavings.toLocaleString()}`}
          description="vs manual remediation"
          icon={DollarSign}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Security Health Score</CardTitle>
          </CardHeader>
          <CardContent>
            <HealthScore score={dashboardStats.healthScore} />
            <p className="mt-2 text-center text-sm text-muted-foreground">
              {dashboardStats.healthScore >= 80
                ? "Good standing"
                : dashboardStats.healthScore >= 60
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
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {recentFindings.map((finding) => (
            <FindingCard key={finding.id} finding={finding} />
          ))}
        </div>
      </div>
    </div>
  );
}
