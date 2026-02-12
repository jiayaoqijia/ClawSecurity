import { useAppStore } from "@/lib/store";
import { SecurityScore } from "@/components/SecurityScore";
import { SeverityBadge } from "@/components/SeverityBadge";
import { ProtectionBadge } from "@/components/ProtectionBadge";

/** Compute a 0-100 security score from finding stats. */
function computeScore(stats: { critical: number; high: number; medium: number; low: number }): number {
  const weighted = stats.critical * 10 + stats.high * 5 + stats.medium * 2 + stats.low * 1;
  // Start at 100, subtract weighted findings, floor at 0
  return Math.max(0, Math.min(100, 100 - weighted));
}

export function Dashboard() {
  const stats = useAppStore((s) => s.stats);
  const findings = useAppStore((s) => s.findings);
  const syncStatus = useAppStore((s) => s.syncStatus);
  const activity = useAppStore((s) => s.activity);
  const subscription = useAppStore((s) => s.subscription);
  const usage = useAppStore((s) => s.usage);
  const alertStats = useAppStore((s) => s.alertStats);
  const protectionStatus = useAppStore((s) => s.protectionStatus);
  const score = computeScore(stats);

  const recentFindings = findings.filter((f) => !f.dismissed).slice(0, 5);
  const recentActivity = activity.slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-semibold text-zinc-100">Dashboard</h1>
        {subscription && (
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold uppercase ${
              subscription.tier === "enterprise"
                ? "bg-purple-700 text-purple-100"
                : subscription.tier === "pro"
                  ? "bg-emerald-700 text-emerald-100"
                  : "bg-zinc-600 text-zinc-200"
            }`}
          >
            {subscription.tier}
          </span>
        )}
        {usage && subscription && (
          <span className="text-xs text-zinc-400">
            {subscription.tier === "enterprise"
              ? "Unlimited fixes"
              : subscription.tier === "pro"
                ? `${usage.fixesUsedThisMonth}/${usage.fixesUsedThisMonth + usage.fixesRemaining} fixes`
                : null}
          </span>
        )}
      </div>

      {/* Top row: score + summary cards */}
      <div className="grid grid-cols-4 gap-4">
        <div className="flex items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 p-4">
          <SecurityScore score={score} />
        </div>

        <SummaryCard
          label="Critical"
          count={stats.critical}
          color="text-red-400"
          bg="bg-red-950/50"
        />
        <SummaryCard
          label="High"
          count={stats.high}
          color="text-orange-400"
          bg="bg-orange-950/50"
        />
        <SummaryCard
          label="Medium / Low"
          count={stats.medium + stats.low}
          color="text-yellow-400"
          bg="bg-yellow-950/50"
        />
      </div>

      {/* Protection + Alerts row */}
      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
          <p className="text-xs text-zinc-400">Protection Status</p>
          <div className="mt-2">
            <ProtectionBadge mode={protectionStatus.mode} />
          </div>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-zinc-400">Active Alerts</p>
              <p className="mt-1 text-2xl font-bold text-zinc-100">
                {alertStats ? alertStats.open : 0}
              </p>
            </div>
            {alertStats && alertStats.critical > 0 && (
              <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">
                {alertStats.critical} critical
              </span>
            )}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
          <p className="text-xs text-zinc-400">Threats Blocked Today</p>
          <p className="mt-1 text-2xl font-bold text-red-400">
            {protectionStatus.threats_blocked_today}
          </p>
        </div>
      </div>

      {/* Sync status */}
      <div className="flex items-center gap-4 rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm">
        <span className="text-zinc-400">
          Total findings: <strong className="text-zinc-100">{stats.total}</strong>
        </span>
        <span className="text-zinc-400">
          Unsynced: <strong className="text-yellow-400">{stats.unsynced}</strong>
        </span>
        <span className="text-zinc-400">
          Cloud:{" "}
          <strong className={syncStatus.isConnected ? "text-green-400" : "text-zinc-500"}>
            {syncStatus.isConnected ? "Connected" : "Offline"}
          </strong>
        </span>
      </div>

      <div className="grid grid-cols-2 gap-6">
        {/* Recent findings */}
        <div>
          <h2 className="mb-3 text-sm font-medium text-zinc-300">Recent Findings</h2>
          <div className="space-y-2">
            {recentFindings.length === 0 ? (
              <p className="text-sm text-zinc-500">No findings yet.</p>
            ) : (
              recentFindings.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center gap-3 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm"
                >
                  <SeverityBadge severity={f.severity} />
                  <span className="flex-1 truncate text-zinc-300">{f.title}</span>
                  <span className="font-mono text-xs text-zinc-500">{f.file_path}</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent activity */}
        <div>
          <h2 className="mb-3 text-sm font-medium text-zinc-300">Recent Activity</h2>
          <div className="space-y-2">
            {recentActivity.length === 0 ? (
              <p className="text-sm text-zinc-500">No agent activity yet.</p>
            ) : (
              recentActivity.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center gap-3 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm"
                >
                  <span className="text-zinc-400">{a.action}</span>
                  <span className="flex-1 truncate font-mono text-xs text-zinc-500">
                    {a.target}
                  </span>
                  {a.risk_score !== null && (
                    <span
                      className={`text-xs font-medium ${
                        a.risk_score >= 0.8
                          ? "text-red-400"
                          : a.risk_score >= 0.5
                            ? "text-orange-400"
                            : "text-green-400"
                      }`}
                    >
                      {a.risk_score.toFixed(2)}
                    </span>
                  )}
                  {a.blocked && (
                    <span className="text-xs text-red-400">BLOCKED</span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function SummaryCard({
  label,
  count,
  color,
  bg,
}: {
  label: string;
  count: number;
  color: string;
  bg: string;
}) {
  return (
    <div className={`rounded-lg border border-zinc-800 ${bg} p-4`}>
      <p className="text-xs text-zinc-400">{label}</p>
      <p className={`mt-1 text-3xl font-bold ${color}`}>{count}</p>
    </div>
  );
}
