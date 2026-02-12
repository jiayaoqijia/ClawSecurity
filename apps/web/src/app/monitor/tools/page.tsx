"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Wrench,
  Server,
  BarChart3,
  ShieldCheck,
  ShieldQuestion,
  ShieldBan,
} from "lucide-react";
import {
  getToolCalls,
  getToolStats,
  getMcpServers,
  type ToolCallResponse,
  type ToolStatsResponse,
  type McpServerResponse,
} from "@/lib/api";

const riskColors: Record<string, string> = {
  safe: "bg-green-500/20 text-green-300 border-green-500",
  moderate: "bg-yellow-500/20 text-yellow-300 border-yellow-500",
  dangerous: "bg-orange-500/20 text-orange-300 border-orange-500",
  critical: "bg-red-500/20 text-red-300 border-red-500",
};

const trustColors: Record<string, string> = {
  trusted: "bg-green-500/20 text-green-300 border-green-500",
  verified: "bg-blue-500/20 text-blue-300 border-blue-500",
  unknown: "bg-yellow-500/20 text-yellow-300 border-yellow-500",
  blocked: "bg-red-500/20 text-red-300 border-red-500",
};

const trustIcons: Record<string, React.ReactNode> = {
  trusted: <ShieldCheck className="h-4 w-4 text-green-400" />,
  verified: <ShieldCheck className="h-4 w-4 text-blue-400" />,
  unknown: <ShieldQuestion className="h-4 w-4 text-yellow-400" />,
  blocked: <ShieldBan className="h-4 w-4 text-red-400" />,
};

/** Derive a human-readable risk level from a numeric risk score (0-100). */
function deriveRiskLevel(riskScore: number): string {
  if (riskScore >= 75) return "critical";
  if (riskScore >= 50) return "dangerous";
  if (riskScore >= 25) return "moderate";
  return "safe";
}

function formatTimestamp(dateStr: string): string {
  return new Date(dateStr).toLocaleString();
}

/** Build risky-tools table rows from ToolStatsResponse aggregate data. */
function buildRiskyTools(stats: ToolStatsResponse) {
  const entries = Object.entries(stats.callsByTool);
  return entries
    .map(([name, calls]) => {
      const blocked = stats.blockedByTool[name] ?? 0;
      const blockedRate = calls > 0 ? Math.round((blocked / calls) * 100) : 0;
      return { name, calls, blockedRate };
    })
    .filter((t) => t.blockedRate > 0)
    .sort((a, b) => b.blockedRate - a.blockedRate);
}

export default function ToolsMonitorPage() {
  const [activeTab, setActiveTab] = useState("calls");
  const [filterAgent, setFilterAgent] = useState("all");
  const [filterRisk, setFilterRisk] = useState("all");
  const [filterBlocked, setFilterBlocked] = useState("all");

  const [toolCalls, setToolCalls] = useState<ToolCallResponse[]>([]);
  const [mcpServers, setMcpServers] = useState<McpServerResponse[]>([]);
  const [stats, setStats] = useState<ToolStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function fetchData() {
      setLoading(true);
      try {
        const [callsData, serversData, statsData] = await Promise.all([
          getToolCalls().catch(() => [] as ToolCallResponse[]),
          getMcpServers().catch(() => ({ servers: [] as McpServerResponse[] })),
          getToolStats().catch(() => null),
        ]);
        if (cancelled) return;
        setToolCalls(callsData);
        setMcpServers(serversData.servers);
        setStats(statsData);
      } catch {
        // On any unexpected error, leave empty state
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchData();
    return () => {
      cancelled = true;
    };
  }, []);

  const agents = [...new Set(toolCalls.map((tc) => tc.agentId))];

  const filteredCalls = toolCalls.filter((tc) => {
    const riskLevel = deriveRiskLevel(tc.riskScore);
    if (filterAgent !== "all" && tc.agentId !== filterAgent) return false;
    if (filterRisk !== "all" && riskLevel !== filterRisk) return false;
    if (filterBlocked === "blocked" && !tc.blocked) return false;
    if (filterBlocked === "allowed" && tc.blocked) return false;
    return true;
  });

  const totalCalls = stats?.totalCalls ?? toolCalls.length;
  const blockedCalls =
    stats?.blockedCalls ?? toolCalls.filter((tc) => tc.blocked).length;
  const riskyTools = stats ? buildRiskyTools(stats) : [];

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Tool & MCP Monitor
          </h1>
          <p className="text-muted-foreground">
            Monitor tool calls, MCP server security, and usage statistics
          </p>
        </div>
        <div className="flex items-center justify-center py-16">
          <p className="text-muted-foreground">Loading tool data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          Tool & MCP Monitor
        </h1>
        <p className="text-muted-foreground">
          Monitor tool calls, MCP server security, and usage statistics
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Calls</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totalCalls}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Blocked</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-red-400">{blockedCalls}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">MCP Servers</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{mcpServers.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Block Rate</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {totalCalls > 0
                ? `${Math.round((blockedCalls / totalCalls) * 100)}%`
                : "0%"}
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="calls">
            <Wrench className="mr-2 h-4 w-4" />
            Tool Calls
          </TabsTrigger>
          <TabsTrigger value="servers">
            <Server className="mr-2 h-4 w-4" />
            MCP Servers
          </TabsTrigger>
          <TabsTrigger value="statistics">
            <BarChart3 className="mr-2 h-4 w-4" />
            Statistics
          </TabsTrigger>
        </TabsList>

        {/* Tool Calls Tab */}
        <TabsContent value="calls">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <select
                className="rounded-md border bg-background px-3 py-2 text-sm"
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
              <select
                className="rounded-md border bg-background px-3 py-2 text-sm"
                value={filterRisk}
                onChange={(e) => setFilterRisk(e.target.value)}
                aria-label="Filter by risk level"
              >
                <option value="all">All Risk Levels</option>
                <option value="safe">Safe</option>
                <option value="moderate">Moderate</option>
                <option value="dangerous">Dangerous</option>
                <option value="critical">Critical</option>
              </select>
              <select
                className="rounded-md border bg-background px-3 py-2 text-sm"
                value={filterBlocked}
                onChange={(e) => setFilterBlocked(e.target.value)}
                aria-label="Filter by status"
              >
                <option value="all">All Statuses</option>
                <option value="blocked">Blocked</option>
                <option value="allowed">Allowed</option>
              </select>
            </div>

            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Agent</TableHead>
                      <TableHead>Tool</TableHead>
                      <TableHead>Risk</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>MCP Server</TableHead>
                      <TableHead>Timestamp</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCalls.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="py-8 text-center text-muted-foreground"
                        >
                          No tool calls found
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredCalls.map((tc) => {
                        const riskLevel = deriveRiskLevel(tc.riskScore);
                        return (
                          <TableRow key={tc.id}>
                            <TableCell className="font-mono text-sm">
                              {tc.agentId}
                            </TableCell>
                            <TableCell className="font-mono text-sm">
                              {tc.toolName}
                            </TableCell>
                            <TableCell>
                              <Badge className={riskColors[riskLevel] ?? ""}>
                                {riskLevel}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              {tc.blocked ? (
                                <Badge className="bg-red-500/20 text-red-300 border-red-500">
                                  Blocked
                                </Badge>
                              ) : (
                                <Badge className="bg-green-500/20 text-green-300 border-green-500">
                                  Allowed
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              {tc.mcpServer ? (
                                <span className="font-mono text-xs">
                                  {tc.mcpServer}
                                </span>
                              ) : (
                                <span className="text-xs text-muted-foreground">
                                  direct
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {formatTimestamp(tc.timestamp)}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* MCP Servers Tab */}
        <TabsContent value="servers">
          <div className="grid gap-4 md:grid-cols-2">
            {mcpServers.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-muted-foreground">
                  No MCP servers found
                </CardContent>
              </Card>
            ) : (
              mcpServers.map((server) => (
                <Card key={server.id}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {trustIcons[server.trustLevel]}
                        <CardTitle className="text-sm font-medium">
                          {server.name}
                        </CardTitle>
                      </div>
                      <Badge
                        className={trustColors[server.trustLevel] ?? ""}
                      >
                        {server.trustLevel}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">URL</span>
                      <span className="max-w-xs truncate font-mono text-xs">
                        {server.url}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Verified</span>
                      <span>{server.verified ? "Yes" : "No"}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Last Audit</span>
                      <span className="text-xs">
                        {server.lastAuditAt
                          ? formatTimestamp(server.lastAuditAt)
                          : "Never"}
                      </span>
                    </div>
                    <div className="text-sm">
                      <span className="text-muted-foreground">
                        Allowed Tools:
                      </span>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {server.allowedTools.length > 0 ? (
                          server.allowedTools.map((tool) => (
                            <Badge key={tool} variant="outline" className="text-xs">
                              {tool}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            None (all blocked)
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2 pt-2">
                      <Button variant="outline" size="sm">
                        Audit
                      </Button>
                      {server.trustLevel !== "blocked" && (
                        <Button variant="outline" size="sm">
                          Block
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        {/* Statistics Tab */}
        <TabsContent value="statistics">
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">
                  Tool Calls Per Day
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-end gap-2" data-testid="calls-chart">
                  {stats && totalCalls > 0 ? (
                    <div className="flex flex-col items-center gap-1">
                      <div className="flex flex-col items-center">
                        <span className="text-xs text-muted-foreground">
                          {totalCalls}
                        </span>
                        <div
                          className="w-8 rounded-t bg-blue-500"
                          style={{ height: "120px" }}
                        />
                        <div
                          className="w-8 rounded-b bg-red-500"
                          style={{
                            height:
                              totalCalls > 0
                                ? `${Math.max((blockedCalls / totalCalls) * 120, 2)}px`
                                : "0px",
                          }}
                        />
                      </div>
                      <span className="text-xs">Total</span>
                    </div>
                  ) : (
                    <p className="py-8 text-center text-muted-foreground w-full">
                      No chart data available
                    </p>
                  )}
                </div>
                <div className="mt-3 flex gap-4 text-xs">
                  <div className="flex items-center gap-1">
                    <div className="h-2 w-2 rounded bg-blue-500" />
                    Total Calls
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="h-2 w-2 rounded bg-red-500" />
                    Blocked
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">
                  Top Risky Tools
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tool</TableHead>
                      <TableHead>Total Calls</TableHead>
                      <TableHead>Block Rate</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {riskyTools.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={3}
                          className="py-8 text-center text-muted-foreground"
                        >
                          No risky tool data available
                        </TableCell>
                      </TableRow>
                    ) : (
                      riskyTools.map((tool) => (
                        <TableRow key={tool.name}>
                          <TableCell className="font-mono text-sm">
                            {tool.name}
                          </TableCell>
                          <TableCell>{tool.calls}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="h-2 w-16 rounded-full bg-muted">
                                <div
                                  className="h-2 rounded-full bg-red-500"
                                  style={{ width: `${tool.blockedRate}%` }}
                                />
                              </div>
                              <span className="text-sm">
                                {tool.blockedRate}%
                              </span>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
