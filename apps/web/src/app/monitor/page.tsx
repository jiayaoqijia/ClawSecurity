"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { WorkerTerminal } from "@/components/worker-terminal";
import { Activity, Cpu, HardDrive, Clock, Loader2 } from "lucide-react";
import {
  getWorkers,
  getPoolStatus,
  type WorkerResponse,
  type PoolStatusResponse,
} from "@/lib/api";

const REFRESH_INTERVAL_MS = 10_000;
const WS_BASE = process.env["NEXT_PUBLIC_WS_URL"] ?? "ws://localhost:3001";

const workerStatusColors: Record<string, string> = {
  scanning: "bg-blue-500 text-white border-blue-500",
  fixing: "bg-purple-500 text-white border-purple-500",
  idle: "bg-muted text-muted-foreground border-border",
  offline: "bg-red-500/20 text-red-400 border-red-500",
};

function formatMs(ms: number): string {
  if (ms <= 0) return "N/A";
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

function formatHeartbeat(lastHeartbeat: string | null): string {
  if (!lastHeartbeat) return "never";
  const diff = Date.now() - new Date(lastHeartbeat).getTime();
  if (diff < 60_000) return `${Math.round(diff / 1000)}s ago`;
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)}m ago`;
  return `${Math.round(diff / 3_600_000)}h ago`;
}

export default function MonitorPage() {
  const [workers, setWorkers] = useState<WorkerResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [poolStatus, setPoolStatus] = useState<PoolStatusResponse | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const data = await getWorkers();
      setWorkers(data);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }

    try {
      const status = await getPoolStatus();
      setPoolStatus(status);
    } catch {
      // Pool stats unavailable; keep previous or null
    }
  }, []);

  useEffect(() => {
    void fetchData();
    const interval = setInterval(() => {
      void fetchData();
    }, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [fetchData]);

  const activeCount = workers.filter(
    (w) => w.status !== "idle" && w.status !== "offline",
  ).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Agent Monitor</h1>
        <p className="text-muted-foreground">
          Live status of worker agents
        </p>
      </div>

      {error && (
        <Card className="border-red-500/50">
          <CardContent className="pt-4">
            <p className="text-sm text-red-400">
              Failed to fetch workers: {error}
            </p>
          </CardContent>
        </Card>
      )}

      {workers.length === 0 && !error ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">No workers registered</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Workers will appear here once they connect to the API
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {workers.map((worker) => (
            <Card key={worker.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium">
                    {worker.name ?? worker.id}
                  </CardTitle>
                  <Badge className={workerStatusColors[worker.status] ?? workerStatusColors["idle"]}>
                    {worker.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <p className="mb-3 text-xs text-muted-foreground">
                  {worker.currentJobId
                    ? `Working on ${worker.currentJobId}`
                    : "Waiting for assignment"}
                </p>
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatHeartbeat(worker.lastHeartbeat)}
                  </span>
                  {worker.capacity && typeof worker.capacity === "object" && (
                    <>
                      {"cpu" in worker.capacity && (
                        <span className="flex items-center gap-1">
                          <Cpu className="h-3 w-3" />
                          {String(worker.capacity.cpu)}%
                        </span>
                      )}
                      {"mem" in worker.capacity && (
                        <span className="flex items-center gap-1">
                          <HardDrive className="h-3 w-3" />
                          {String(worker.capacity.mem)} MiB
                        </span>
                      )}
                    </>
                  )}
                </div>

                <div className="mt-3">
                  <WorkerTerminal
                    lines={[]}
                    websocketUrl={
                      worker.status !== "offline" && worker.status !== "idle"
                        ? `${WS_BASE}/api/v1/stream/worker/${worker.id}`
                        : undefined
                    }
                  />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5" />
            System Status
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1">
              <p className="text-sm font-medium">Active Workers</p>
              <p className="text-2xl font-bold">
                {poolStatus
                  ? `${poolStatus.activeWorkers}/${poolStatus.totalWorkers}`
                  : `${activeCount}/${workers.length}`}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium">Queue Depth</p>
              <p className="text-2xl font-bold">
                {poolStatus ? poolStatus.queueDepth : "--"}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium">Avg Scan Time</p>
              <p className="text-2xl font-bold">
                {poolStatus ? formatMs(poolStatus.avgScanTimeMs) : "--"}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium">Utilization</p>
              <p className="text-2xl font-bold">
                {poolStatus ? `${Math.round(poolStatus.utilization * 100)}%` : "--"}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
