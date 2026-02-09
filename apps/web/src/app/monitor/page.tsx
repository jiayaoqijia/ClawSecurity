"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { WorkerTerminal } from "@/components/worker-terminal";
import { Activity, Cpu, HardDrive, Clock } from "lucide-react";

const mockWorkers = [
  {
    id: "w1",
    name: "inquisitor-01",
    status: "scanning",
    task: "Scanning example/web-app with Semgrep",
    uptime: "2m 34s",
    cpu: "43%",
    mem: "128 MiB",
    terminalLines: [
      "$ semgrep --config=auto --json .",
      "\x1b[33mRunning 847 rules...\x1b[0m",
      "\x1b[32mScanning 142 files...\x1b[0m",
      "\x1b[36m[INFO]\x1b[0m src/db/users.ts: SQL injection detected (A03:2021)",
      "\x1b[36m[INFO]\x1b[0m src/config/api.ts: Hardcoded API key (A07:2021)",
      "\x1b[33m[WARN]\x1b[0m Processing large file: src/utils/merge.ts (2.4KB)",
    ],
  },
  {
    id: "w2",
    name: "surgeon-01",
    status: "idle",
    task: "Waiting for assignment",
    uptime: "15m 02s",
    cpu: "2%",
    mem: "64 MiB",
    terminalLines: [
      "$ clawsec worker --role=surgeon --idle",
      "\x1b[32m[READY]\x1b[0m Worker surgeon-01 registered",
      "\x1b[33m[IDLE]\x1b[0m Waiting for fix assignment...",
    ],
  },
  {
    id: "w3",
    name: "inquisitor-02",
    status: "scanning",
    task: "Running Trivy on example/api-server",
    uptime: "1m 12s",
    cpu: "67%",
    mem: "256 MiB",
    terminalLines: [
      "$ trivy fs --format json --severity HIGH,CRITICAL .",
      "\x1b[34m2026-02-09T10:15:32Z\x1b[0m \x1b[36mINFO\x1b[0m Vulnerability scanning...",
      "\x1b[34m2026-02-09T10:15:33Z\x1b[0m \x1b[36mINFO\x1b[0m Scanning node_modules/",
      "\x1b[34m2026-02-09T10:15:34Z\x1b[0m \x1b[31mHIGH\x1b[0m lodash@4.17.20 (CVE-2021-23337)",
      "\x1b[34m2026-02-09T10:15:34Z\x1b[0m \x1b[36mINFO\x1b[0m Scanning Dockerfile...",
    ],
  },
];

const workerStatusColors: Record<string, string> = {
  scanning: "bg-blue-500 text-white border-blue-500",
  fixing: "bg-purple-500 text-white border-purple-500",
  idle: "bg-muted text-muted-foreground border-border",
};

export default function MonitorPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Agent Monitor</h1>
        <p className="text-muted-foreground">
          Live status of worker agents
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {mockWorkers.map((worker) => (
          <Card key={worker.id}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-medium">
                  {worker.name}
                </CardTitle>
                <Badge className={workerStatusColors[worker.status]}>
                  {worker.status}
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <p className="mb-3 text-xs text-muted-foreground">
                {worker.task}
              </p>
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {worker.uptime}
                </span>
                <span className="flex items-center gap-1">
                  <Cpu className="h-3 w-3" />
                  {worker.cpu}
                </span>
                <span className="flex items-center gap-1">
                  <HardDrive className="h-3 w-3" />
                  {worker.mem}
                </span>
              </div>

              <div className="mt-3">
                <WorkerTerminal lines={worker.terminalLines} />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5" />
            System Status
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <p className="text-sm font-medium">Active Workers</p>
              <p className="text-2xl font-bold">2/3</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium">Queue Depth</p>
              <p className="text-2xl font-bold">4</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium">Avg Scan Time</p>
              <p className="text-2xl font-bold">3m 22s</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
