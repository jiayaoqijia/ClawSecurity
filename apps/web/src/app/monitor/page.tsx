"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Shield,
  AlertTriangle,
  Bell,
  Activity,
  Eye,
  Check,
  CheckCircle2,
  XCircle,
  Terminal,
  Loader2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  getAlerts,
  getAlertStats,
  getDynamicEvents,
  getDynamicStats,
  updateAlert,
  type AlertResponse,
  type AlertStatsResponse,
  type IoEventResponse,
  type DynamicStatsResponse,
} from "@/lib/api";

const PAGE_SIZE = 10;
const LIVE_FEED_INTERVAL_MS = 5_000;

const severityColors: Record<string, string> = {
  critical: "bg-red-500 text-white border-red-500",
  high: "bg-orange-500 text-white border-orange-500",
  medium: "bg-yellow-500 text-black border-yellow-500",
  low: "bg-blue-500 text-white border-blue-500",
};

function formatRelativeTime(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  if (diff < 60_000) return `${Math.round(diff / 1000)}s ago`;
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)}h ago`;
  return `${Math.round(diff / 86_400_000)}d ago`;
}

export default function MonitorPage() {
  const [activeTab, setActiveTab] = useState("overview");
  const [alerts, setAlerts] = useState<AlertResponse[]>([]);
  const [alertStats, setAlertStats] = useState<AlertStatsResponse | null>(null);
  const [dynamicEvents, setDynamicEvents] = useState<IoEventResponse[]>([]);
  const [dynamicStats, setDynamicStats] = useState<DynamicStatsResponse | null>(null);
  const [alertFilters, setAlertFilters] = useState({ severity: "all", status: "all", type: "all" });
  const [eventFilters, setEventFilters] = useState({ eventType: "all" });
  const [alertPage, setAlertPage] = useState(0);
  const [eventPage, setEventPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [liveFeed, setLiveFeed] = useState<Array<{ id: string; kind: "alert" | "event"; text: string; createdAt: string }>>([]);

  // Load overview stats + recent alerts on mount
  useEffect(() => {
    async function loadOverview() {
      setLoading(true);
      try {
        const [aStats, dStats, recentAlerts] = await Promise.all([
          getAlertStats().catch(() => null),
          getDynamicStats().catch(() => null),
          getAlerts({ limit: 5 }).catch(() => []),
        ]);
        setAlertStats(aStats);
        setDynamicStats(dStats);
        setAlerts(Array.isArray(recentAlerts) ? recentAlerts : []);
      } finally {
        setLoading(false);
      }
    }
    void loadOverview();
  }, []);

  // Load alerts when tab activates or filters change
  const loadAlerts = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { limit: PAGE_SIZE, offset: alertPage * PAGE_SIZE };
      if (alertFilters.severity !== "all") params["severity"] = alertFilters.severity;
      if (alertFilters.status !== "all") params["status"] = alertFilters.status;
      if (alertFilters.type !== "all") params["type"] = alertFilters.type;
      const data = await getAlerts(params as Parameters<typeof getAlerts>[0]);
      setAlerts(Array.isArray(data) ? data : []);
    } catch {
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  }, [alertFilters, alertPage]);

  useEffect(() => {
    if (activeTab === "alerts") void loadAlerts();
  }, [activeTab, loadAlerts]);

  // Load events when tab activates or filters change
  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { limit: PAGE_SIZE, offset: eventPage * PAGE_SIZE };
      if (eventFilters.eventType !== "all") params["eventType"] = eventFilters.eventType;
      const data = await getDynamicEvents(params as Parameters<typeof getDynamicEvents>[0]);
      setDynamicEvents(Array.isArray(data) ? data : []);
    } catch {
      setDynamicEvents([]);
    } finally {
      setLoading(false);
    }
  }, [eventFilters, eventPage]);

  useEffect(() => {
    if (activeTab === "activity") void loadEvents();
  }, [activeTab, loadEvents]);

  // Live feed auto-refresh
  useEffect(() => {
    if (activeTab !== "live") return;
    let cancelled = false;

    async function fetchFeed() {
      try {
        const [rawAlerts, rawEvents] = await Promise.all([
          getAlerts({ limit: 20 }).catch(() => []),
          getDynamicEvents({ limit: 20 }).catch(() => []),
        ]);
        if (cancelled) return;
        const recentAlerts = Array.isArray(rawAlerts) ? rawAlerts : [];
        const recentEvents = Array.isArray(rawEvents) ? rawEvents : [];
        const merged = [
          ...recentAlerts.map((a: AlertResponse) => ({
            id: `alert-${a.id}`,
            kind: "alert" as const,
            text: `[${a.severity.toUpperCase()}] ${a.title}`,
            createdAt: a.createdAt,
          })),
          ...recentEvents.map((e: IoEventResponse) => ({
            id: `event-${e.id}`,
            kind: "event" as const,
            text: `${e.agentName}: ${e.eventType} - ${e.content.slice(0, 100)}`,
            createdAt: e.createdAt,
          })),
        ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setLiveFeed(merged);
      } catch {
        // ignore
      }
    }

    void fetchFeed();
    const interval = setInterval(() => void fetchFeed(), LIVE_FEED_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeTab]);

  async function handleAlertAction(alertId: string, newStatus: string) {
    try {
      await updateAlert(alertId, newStatus);
      void loadAlerts();
    } catch {
      // ignore
    }
  }

  const securityScore = alertStats ? Math.max(0, 100 - alertStats.open * 5) : 100;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Monitor</h1>
        <p className="text-muted-foreground">
          Continuous visibility into threats, agent activity, and live detection
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="overview">
            <Shield className="mr-2 h-4 w-4" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="alerts">
            <Bell className="mr-2 h-4 w-4" />
            Alerts
          </TabsTrigger>
          <TabsTrigger value="activity">
            <Activity className="mr-2 h-4 w-4" />
            Agent Activity
          </TabsTrigger>
          <TabsTrigger value="live">
            <Eye className="mr-2 h-4 w-4" />
            Live Feed
          </TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview">
          {loading && !alertStats ? (
            <div className="grid gap-4 md:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-24" />
              ))}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid gap-4 md:grid-cols-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">Open Alerts</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold">{alertStats?.open ?? 0}</p>
                    {alertStats && alertStats.critical > 0 && (
                      <Badge className="mt-1 bg-red-500 text-white border-red-500">
                        {alertStats.critical} critical
                      </Badge>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">Events Today</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold">{dynamicStats?.totalEvents ?? 0}</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">Detections</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold">{dynamicStats?.eventsWithDetections ?? 0}</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">Security Score</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold">{securityScore}</p>
                  </CardContent>
                </Card>
              </div>

              <Separator />

              <div>
                <h2 className="mb-4 text-lg font-semibold">Recent Alerts</h2>
                {alertStats && alertStats.total === 0 ? (
                  <p className="text-muted-foreground">No alerts — all clear</p>
                ) : (
                  <div className="space-y-2">
                    {alerts.slice(0, 5).map((alert) => (
                      <div key={alert.id} className="flex items-center gap-3 rounded-md border p-3">
                        <Badge className={severityColors[alert.severity] ?? ""}>
                          {alert.severity}
                        </Badge>
                        <div className="flex-1">
                          <p className="text-sm font-medium">{alert.title}</p>
                          <p className="text-xs text-muted-foreground">{alert.source}</p>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {formatRelativeTime(alert.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex gap-3">
                <Button variant="outline" onClick={() => setActiveTab("alerts")}>
                  View All Alerts
                </Button>
                <Button variant="outline" onClick={() => setActiveTab("activity")}>
                  View Activity
                </Button>
              </div>
            </div>
          )}
        </TabsContent>

        {/* Alerts Tab */}
        <TabsContent value="alerts">
          <div className="space-y-4">
            <div className="flex gap-3">
              <select
                className="rounded-md border bg-background px-3 py-2 text-sm"
                value={alertFilters.severity}
                onChange={(e) => {
                  setAlertFilters((f) => ({ ...f, severity: e.target.value }));
                  setAlertPage(0);
                }}
              >
                <option value="all">All Severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>

              <select
                className="rounded-md border bg-background px-3 py-2 text-sm"
                value={alertFilters.status}
                onChange={(e) => {
                  setAlertFilters((f) => ({ ...f, status: e.target.value }));
                  setAlertPage(0);
                }}
              >
                <option value="all">All Statuses</option>
                <option value="open">Open</option>
                <option value="acknowledged">Acknowledged</option>
                <option value="resolved">Resolved</option>
                <option value="dismissed">Dismissed</option>
              </select>

              <select
                className="rounded-md border bg-background px-3 py-2 text-sm"
                value={alertFilters.type}
                onChange={(e) => {
                  setAlertFilters((f) => ({ ...f, type: e.target.value }));
                  setAlertPage(0);
                }}
              >
                <option value="all">All Types</option>
                <option value="sensitive_data_leak">Sensitive Data Leak</option>
                <option value="suspicious_activity">Suspicious Activity</option>
                <option value="policy_violation">Policy Violation</option>
                <option value="scan_finding">Scan Finding</option>
              </select>
            </div>

            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-20" />
                ))}
              </div>
            ) : alerts.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">No alerts found</p>
            ) : (
              <div className="space-y-3">
                {alerts.map((alert) => (
                  <Card key={alert.id}>
                    <CardContent className="flex items-center gap-4 py-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <Badge className={severityColors[alert.severity] ?? ""}>
                            {alert.severity}
                          </Badge>
                          <span className="font-medium">{alert.title}</span>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {alert.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{alert.source}</Badge>
                        <span className="text-xs text-muted-foreground">
                          {formatRelativeTime(alert.createdAt)}
                        </span>
                        {alert.status === "open" && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleAlertAction(alert.id, "acknowledged")}
                            >
                              <Check className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleAlertAction(alert.id, "dismissed")}
                            >
                              <XCircle className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                        {alert.status === "acknowledged" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleAlertAction(alert.id, "resolved")}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between">
              <Button
                variant="outline"
                size="sm"
                disabled={alertPage === 0}
                onClick={() => setAlertPage((p) => Math.max(0, p - 1))}
              >
                <ChevronLeft className="mr-1 h-4 w-4" />
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={alerts.length < PAGE_SIZE}
                onClick={() => setAlertPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            </div>
          </div>
        </TabsContent>

        {/* Agent Activity Tab */}
        <TabsContent value="activity">
          <div className="space-y-4">
            <div>
              <select
                className="rounded-md border bg-background px-3 py-2 text-sm"
                value={eventFilters.eventType}
                onChange={(e) => {
                  setEventFilters({ eventType: e.target.value });
                  setEventPage(0);
                }}
              >
                <option value="all">All Event Types</option>
                <option value="stdin">stdin</option>
                <option value="stdout">stdout</option>
                <option value="stderr">stderr</option>
                <option value="network_request">network_request</option>
                <option value="network_response">network_response</option>
                <option value="file_read">file_read</option>
                <option value="file_write">file_write</option>
              </select>
            </div>

            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-16" />
                ))}
              </div>
            ) : dynamicEvents.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">
                No agent activity recorded
              </p>
            ) : (
              <div className="space-y-2">
                {dynamicEvents.map((event) => (
                  <div
                    key={event.id}
                    className={`rounded-md border p-3 ${
                      event.detections.length > 0 ? "border-l-4 border-l-red-500" : ""
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{event.agentName}</span>
                      <Badge variant="outline">{event.eventType}</Badge>
                      <span className="ml-auto text-xs text-muted-foreground">
                        {formatRelativeTime(event.createdAt)}
                      </span>
                      {event.detections.length > 0 && (
                        <Badge className="bg-red-500 text-white border-red-500">
                          {event.detections.length} detection{event.detections.length !== 1 ? "s" : ""}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
                      {event.content.slice(0, 200)}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between">
              <Button
                variant="outline"
                size="sm"
                disabled={eventPage === 0}
                onClick={() => setEventPage((p) => Math.max(0, p - 1))}
              >
                <ChevronLeft className="mr-1 h-4 w-4" />
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={dynamicEvents.length < PAGE_SIZE}
                onClick={() => setEventPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            </div>
          </div>
        </TabsContent>

        {/* Live Feed Tab */}
        <TabsContent value="live">
          <div className="space-y-2">
            {liveFeed.length === 0 ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                <span className="text-muted-foreground">Loading live feed...</span>
              </div>
            ) : (
              liveFeed.map((entry, idx) => (
                <div
                  key={entry.id}
                  className={`flex items-center gap-3 rounded-md px-3 py-2 ${
                    idx % 2 === 0 ? "bg-muted/50" : ""
                  }`}
                >
                  <span className="text-xs text-muted-foreground">
                    {formatRelativeTime(entry.createdAt)}
                  </span>
                  {entry.kind === "alert" ? (
                    <AlertTriangle className="h-4 w-4 text-orange-400" />
                  ) : (
                    <Terminal className="h-4 w-4 text-blue-400" />
                  )}
                  <span className="text-sm">{entry.text}</span>
                </div>
              ))
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
