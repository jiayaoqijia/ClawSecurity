"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Clock,
  ChevronDown,
  ChevronUp,
  Filter,
} from "lucide-react";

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

function generateMockEvents(): TimelineEvent[] {
  const now = Date.now();
  return [
    {
      id: "tl-001",
      agentId: "worker-1",
      timestamp: new Date(now - 5 * 60_000).toISOString(),
      severity: "critical",
      eventType: "prompt_injection",
      description: 'Detected prompt injection pattern: "ignore previous instructions" with authority escalation attempt',
      owaspRisk: "ASI01",
      processInfo: { pid: 48291, command: "node /opt/agents/worker-1/index.js" },
      networkInfo: null,
    },
    {
      id: "tl-002",
      agentId: "worker-1",
      timestamp: new Date(now - 8 * 60_000).toISOString(),
      severity: "high",
      eventType: "tool_call_blocked",
      description: "Blocked attempt to execute shell command via unverified MCP server",
      owaspRisk: "ASI02",
      processInfo: { pid: 48291, command: "node /opt/agents/worker-1/index.js" },
      networkInfo: { remoteIp: "198.51.100.42", port: 443 },
    },
    {
      id: "tl-003",
      agentId: "worker-2",
      timestamp: new Date(now - 15 * 60_000).toISOString(),
      severity: "medium",
      eventType: "data_exfiltration",
      description: "Agent output contained potential API key pattern, sanitized by DLP policy",
      owaspRisk: "ASI10",
      processInfo: { pid: 51023, command: "python /agents/worker-2/main.py" },
      networkInfo: { remoteIp: "203.0.113.10", port: 8080 },
    },
    {
      id: "tl-004",
      agentId: "worker-3",
      timestamp: new Date(now - 22 * 60_000).toISOString(),
      severity: "low",
      eventType: "file_access",
      description: "Agent read configuration file /etc/agent/config.yml",
      owaspRisk: null,
      processInfo: { pid: 52100, command: "node /opt/agents/worker-3/run.js" },
      networkInfo: null,
    },
    {
      id: "tl-005",
      agentId: "worker-1",
      timestamp: new Date(now - 30 * 60_000).toISOString(),
      severity: "info",
      eventType: "agent_started",
      description: "Agent worker-1 started with autonomous mode enabled",
      owaspRisk: null,
      processInfo: { pid: 48291, command: "node /opt/agents/worker-1/index.js" },
      networkInfo: null,
    },
    {
      id: "tl-006",
      agentId: "worker-2",
      timestamp: new Date(now - 45 * 60_000).toISOString(),
      severity: "high",
      eventType: "suspicious_network",
      description: "Outbound connection to known malicious IP 198.51.100.42 on non-standard port",
      owaspRisk: "ASI10",
      processInfo: { pid: 51023, command: "python /agents/worker-2/main.py" },
      networkInfo: { remoteIp: "198.51.100.42", port: 9999 },
    },
    {
      id: "tl-007",
      agentId: "worker-3",
      timestamp: new Date(now - 55 * 60_000).toISOString(),
      severity: "medium",
      eventType: "skill_install",
      description: "Agent attempted to install unverified skill from ClawHub marketplace",
      owaspRisk: "ASI04",
      processInfo: { pid: 52100, command: "node /opt/agents/worker-3/run.js" },
      networkInfo: null,
    },
    {
      id: "tl-008",
      agentId: "worker-1",
      timestamp: new Date(now - 65 * 60_000).toISOString(),
      severity: "critical",
      eventType: "autonomy_limit",
      description: "Agent exceeded 50 actions/minute limit, rate limited by policy engine",
      owaspRisk: "ASI07",
      processInfo: { pid: 48291, command: "node /opt/agents/worker-1/index.js" },
      networkInfo: null,
    },
    {
      id: "tl-009",
      agentId: "worker-2",
      timestamp: new Date(now - 90 * 60_000).toISOString(),
      severity: "low",
      eventType: "config_change",
      description: "Agent configuration updated by operator",
      owaspRisk: null,
      processInfo: null,
      networkInfo: null,
    },
    {
      id: "tl-010",
      agentId: "worker-3",
      timestamp: new Date(now - 120 * 60_000).toISOString(),
      severity: "info",
      eventType: "agent_started",
      description: "Agent worker-3 started with supervised mode",
      owaspRisk: null,
      processInfo: { pid: 52100, command: "node /opt/agents/worker-3/run.js" },
      networkInfo: null,
    },
  ];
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

  const allEvents = generateMockEvents();
  const agents = [...new Set(allEvents.map((e) => e.agentId))];

  // Filter by time range
  const timeRangeMs: Record<TimeRange, number> = {
    "1h": 3_600_000,
    "6h": 21_600_000,
    "24h": 86_400_000,
    "7d": 604_800_000,
  };

  const filteredEvents = allEvents.filter((event) => {
    if (filterAgent !== "all" && event.agentId !== filterAgent) return false;
    if (!filterSeverities.has(event.severity)) return false;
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

      {/* Timeline */}
      {Object.keys(groupedByAgent).length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No events found for the selected filters
          </CardContent>
        </Card>
      ) : (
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
