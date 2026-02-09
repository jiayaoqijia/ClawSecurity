import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  },
  {
    id: "w2",
    name: "surgeon-01",
    status: "idle",
    task: "Waiting for assignment",
    uptime: "15m 02s",
    cpu: "2%",
    mem: "64 MiB",
  },
  {
    id: "w3",
    name: "inquisitor-02",
    status: "scanning",
    task: "Running Trivy on example/api-server",
    uptime: "1m 12s",
    cpu: "67%",
    mem: "256 MiB",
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

              <div className="mt-3 rounded-md bg-black p-3 font-mono text-[10px] leading-4 text-green-400">
                <div>$ semgrep --config=auto --json .</div>
                <div className="text-muted-foreground">
                  Running 847 rules...
                </div>
                <div className="text-muted-foreground">
                  Scanning 142 files...
                </div>
                <div className="animate-pulse">|</div>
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
