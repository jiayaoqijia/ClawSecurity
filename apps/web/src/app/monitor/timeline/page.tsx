"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Clock,
  ChevronDown,
  ChevronUp,
  Filter,
} from "lucide-react";
import { getAlerts, type AlertResponse } from "@/lib/api";

const severityColors: Record<string, string> = {
  critical: "bg-red-500",
  high: "bg-orange-500",
  medium: "bg-yellow-500",
  low: "bg-blue-500",
  info: "bg-gray-500",
};

const severityBadgeColors: Record<string, string> = {
  critical: "bg-red-500 text-white border-red-500",
  high: "bg-orange-500 text-white border-orange-500",
  medium: "bg-yellow-500 text-black border-yellow-500",
  low: "bg-blue-500 text-white border-blue-500",
  info: "bg-gray-500 text-white border-gray-500",
};

const OWASP_LABELS: Record<string, string> = {
  ASI01: "Agent Goal Hijack",
  ASI02: "Tool Misuse & Exploitation",
  ASI03: "Identity & Privilege Abuse",
  ASI04: "Supply Chain Vulnerabilities",
  ASI05: "Unexpected Code Execution",
  ASI06: "Memory & Context Poisoning",
  ASI07: "Uncontrolled Autonomy",
  ASI08: "Cascading Failures",
  ASI09: "Human-Agent Trust Exploitation",
  ASI10: "Rogue Agents",
};

type TimeRange = "1h" | "6h" | "24h" | "7d";

interface TimelineEvent {
  id: string;
  agentId: string;
  timestamp: string;
  severity: string;
  eventType: string;
  description: string;
  owaspRisk: string | null;
  processInfo: {
    pid: number;
    command: string;
  } | null;
  networkInfo: {
    remoteIp: string;
    port: number;
  } | null;
}

/** Map an AlertResponse from the API into the local TimelineEvent shape. */
function mapAlertToEvent(alert: AlertResponse): TimelineEvent {
  const meta = (alert.metadata ?? {}) as Record<string, unknown>;
  return {
    id: alert.id,
    agentId: (meta.agentId as string) ?? "unknown",
    timestamp: alert.createdAt,
    severity: alert.severity,
    eventType: alert.type,
    description: alert.description,
    owaspRisk: (meta.owaspRisk as string) ?? null,
    processInfo: meta.pid
      ? { pid: meta.pid as number, command: (meta.command as string) ?? "" }
      : null,
    networkInfo: meta.remoteIp
      ? { remoteIp: meta.remoteIp as string, port: (meta.port as number) ?? 0 }
      : null,
  };
}

function formatTimestamp(dateStr: string): string {
  return new Date(dateStr).toLocaleString();
}

export default function TimelinePage() {
  const [timeRange, setTimeRange] = useState<TimeRange>("24h");
  const [filterAgent, setFilterAgent] = useState("all");
  const [filterSeverities, setFilterSeverities] = useState<Set<string>>(
    new Set(["critical", "high", "medium", "low", "info"]),
  );
  const [expandedEvents, setExpandedEvents] = useState<Set<string>>(new Set());
  const [allEvents, setAllEvents] = useState<TimelineEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getAlerts({ limit: 100 })
      .then((alerts) => {
        if (!cancelled) {
          setAllEvents(alerts.map(mapAlertToEvent));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAllEvents([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const agents = [...new Set(allEvents.map((e) => e.agentId))];

  // Filter by time range
  const timeRangeMs: Record<TimeRange, number> = {
    "1h": 3_600_000,
    "6h": 21_600_000,
    "24h": 86_400_000,
    "7d": 604_800_000,
  };

  // Compute the cutoff once (derived from allEvents load time)
  const [now] = useState(() => Date.now());

  const filteredEvents = allEvents.filter((event) => {
    if (filterAgent !== "all" && event.agentId !== filterAgent) return false;
    if (!filterSeverities.has(event.severity)) return false;
    const age = now - new Date(event.timestamp).getTime();
    if (age > timeRangeMs[timeRange]) return false;
    return true;
  });

  // Group by agent
  const groupedByAgent: Record<string, TimelineEvent[]> = {};
  for (const event of filteredEvents) {
    if (!groupedByAgent[event.agentId]) {
      groupedByAgent[event.agentId] = [];
    }
    groupedByAgent[event.agentId].push(event);
  }

  function toggleSeverity(severity: string) {
    setFilterSeverities((prev) => {
      const next = new Set(prev);
      if (next.has(severity)) {
        next.delete(severity);
      } else {
        next.add(severity);
      }
      return next;
    });
  }

  function toggleExpanded(eventId: string) {
    setExpandedEvents((prev) => {
      const next = new Set(prev);
      if (next.has(eventId)) {
        next.delete(eventId);
      } else {
        next.add(eventId);
      }
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Timeline</h1>
        <p className="text-muted-foreground">
          Chronological event stream grouped by agent
        </p>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-4 py-4">
          {/* Time Range */}
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">Range:</span>
            {(["1h", "6h", "24h", "7d"] as TimeRange[]).map((range) => (
              <Button
                key={range}
                variant={timeRange === range ? "default" : "outline"}
                size="sm"
                onClick={() => setTimeRange(range)}
              >
                {range}
              </Button>
            ))}
          </div>

          {/* Agent Filter */}
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <select
              className="rounded-md border bg-background px-3 py-1.5 text-sm"
              value={filterAgent}
              onChange={(e) => setFilterAgent(e.target.value)}
              aria-label="Filter by agent"
            >
              <option value="all">All Agents</option>
              {agents.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          {/* Severity Filter */}
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Severity:</span>
            {["critical", "high", "medium", "low", "info"].map((sev) => (
              <label key={sev} className="flex items-center gap-1 text-xs">
                <input
                  type="checkbox"
                  checked={filterSeverities.has(sev)}
                  onChange={() => toggleSeverity(sev)}
                />
                <span
                  className={`inline-block h-2 w-2 rounded-full ${severityColors[sev]}`}
                />
                {sev}
              </label>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Summary */}
      <div className="text-sm text-muted-foreground">
        Showing {filteredEvents.length} events in last {timeRange}
      </div>

      {/* Loading state */}
      {loading ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            Loading events...
          </CardContent>
        </Card>
      ) : Object.keys(groupedByAgent).length === 0 ? (
        /* Empty state */
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No events found for the selected filters
          </CardContent>
        </Card>
      ) : (
        /* Timeline */
        Object.entries(groupedByAgent).map(([agentId, events]) => (
          <Card key={agentId}>
            <CardHeader>
              <CardTitle className="text-sm font-medium">
                {agentId}
                <Badge variant="outline" className="ml-2">
                  {events.length} event{events.length !== 1 ? "s" : ""}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {events.map((event) => {
                  const isExpanded = expandedEvents.has(event.id);
                  return (
                    <div key={event.id}>
                      <button
                        className="flex w-full items-start gap-3 rounded-md border p-3 text-left transition-colors hover:bg-muted/50"
                        onClick={() => toggleExpanded(event.id)}
                        data-testid={`event-${event.id}`}
                      >
                        {/* Severity color bar */}
                        <div
                          className={`mt-1 h-full min-h-[16px] w-1 rounded-full ${severityColors[event.severity] ?? "bg-gray-500"}`}
                        />
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs text-muted-foreground">
                              {formatTimestamp(event.timestamp)}
                            </span>
                            <Badge
                              className={
                                severityBadgeColors[event.severity] ?? ""
                              }
                            >
                              {event.severity}
                            </Badge>
                            <Badge variant="outline" className="text-xs">
                              {event.eventType}
                            </Badge>
                            {event.owaspRisk && (
                              <Badge className="bg-amber-500/20 text-amber-300 border-amber-500 text-xs">
                                {event.owaspRisk}:{" "}
                                {OWASP_LABELS[event.owaspRisk] ?? event.owaspRisk}
                              </Badge>
                            )}
                          </div>
                          <p className="mt-1 text-sm">{event.description}</p>
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4 text-muted-foreground" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-muted-foreground" />
                        )}
                      </button>

                      {/* Expanded details */}
                      {isExpanded && (
                        <div className="ml-7 mt-1 rounded-md border border-dashed p-3">
                          <div className="grid gap-4 md:grid-cols-2">
                            {event.processInfo && (
                              <div>
                                <p className="mb-1 text-xs font-medium text-muted-foreground">
                                  Process Info
                                </p>
                                <p className="text-sm">
                                  PID: {event.processInfo.pid}
                                </p>
                                <p className="truncate font-mono text-xs">
                                  {event.processInfo.command}
                                </p>
                              </div>
                            )}
                            {event.networkInfo && (
                              <div>
                                <p className="mb-1 text-xs font-medium text-muted-foreground">
                                  Network Info
                                </p>
                                <p className="text-sm">
                                  IP: {event.networkInfo.remoteIp}
                                </p>
                                <p className="text-sm">
                                  Port: {event.networkInfo.port}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
