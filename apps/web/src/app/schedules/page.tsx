"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useSchedules } from "@/lib/hooks/use-schedules";
import { CalendarClock, Plus, Trash2 } from "lucide-react";

function TableSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex items-center justify-between py-3">
          <div className="space-y-2">
            <Skeleton className="h-4 w-64" />
            <Skeleton className="h-3 w-40" />
          </div>
          <Skeleton className="h-6 w-20" />
        </div>
      ))}
    </div>
  );
}

export default function SchedulesPage() {
  const { schedules, createSchedule, updateSchedule, deleteSchedule, loading, error } =
    useSchedules();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [formRepoUrl, setFormRepoUrl] = useState("");
  const [formCron, setFormCron] = useState("0 2 * * 1");
  const [formEngines, setFormEngines] = useState("semgrep,trivy");
  const [submitting, setSubmitting] = useState(false);

  async function handleCreate() {
    if (!formRepoUrl.trim() || !formCron.trim()) return;
    setSubmitting(true);
    const engines = formEngines
      .split(",")
      .map((e) => e.trim())
      .filter(Boolean);
    await createSchedule({
      repoUrl: formRepoUrl.trim(),
      cronExpression: formCron.trim(),
      engines,
    });
    setSubmitting(false);
    setFormRepoUrl("");
    setFormCron("0 2 * * 1");
    setFormEngines("semgrep,trivy");
    setDialogOpen(false);
  }

  async function handleToggle(id: string, currentEnabled: boolean) {
    await updateSchedule(id, { enabled: !currentEnabled });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Schedules</h1>
        <p className="text-muted-foreground">
          Configure recurring security scans for your repositories
        </p>
      </div>

      {error && (
        <div className="text-sm text-muted-foreground">
          Using cached data. API unavailable.
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5" />
              Scheduled Scans
            </CardTitle>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="gap-1">
                  <Plus className="h-3 w-3" />
                  Create Schedule
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create Scheduled Scan</DialogTitle>
                  <DialogDescription>
                    Set up a recurring security scan for a repository.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Repository URL</label>
                    <Input
                      placeholder="https://github.com/owner/repo"
                      value={formRepoUrl}
                      onChange={(e) => setFormRepoUrl(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">
                      Cron Expression
                    </label>
                    <Input
                      placeholder="0 2 * * 1"
                      value={formCron}
                      onChange={(e) => setFormCron(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Default: Mondays at 2 AM UTC
                    </p>
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">
                      Engines (comma-separated)
                    </label>
                    <Input
                      placeholder="semgrep,trivy,osv-scanner"
                      value={formEngines}
                      onChange={(e) => setFormEngines(e.target.value)}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    onClick={handleCreate}
                    disabled={
                      !formRepoUrl.trim() || !formCron.trim() || submitting
                    }
                  >
                    {submitting ? "Creating..." : "Create Schedule"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <TableSkeleton />
          ) : schedules.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No schedules configured. Create a schedule to run scans
              automatically.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Repository</TableHead>
                  <TableHead>Cron</TableHead>
                  <TableHead>Engines</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Next Run</TableHead>
                  <TableHead className="w-[100px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {schedules.map((schedule) => (
                  <TableRow key={schedule.id}>
                    <TableCell className="font-medium">
                      {schedule.repoUrl}
                    </TableCell>
                    <TableCell>
                      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                        {schedule.cronExpression}
                      </code>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {schedule.engines.map((engine) => (
                          <Badge key={engine} variant="outline" className="text-xs">
                            {engine}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-auto p-0"
                        onClick={() =>
                          handleToggle(schedule.id, schedule.enabled)
                        }
                      >
                        <Badge
                          className={
                            schedule.enabled
                              ? "bg-green-600 text-white border-green-600 cursor-pointer"
                              : "bg-muted text-muted-foreground cursor-pointer"
                          }
                        >
                          {schedule.enabled ? "Enabled" : "Disabled"}
                        </Badge>
                      </Button>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {schedule.nextRunAt
                        ? new Date(schedule.nextRunAt).toLocaleString()
                        : "--"}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => deleteSchedule(schedule.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
