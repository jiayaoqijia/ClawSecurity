"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Shield,
  ArrowLeft,
  Clock,
  Cpu,
  Globe,
  FileText,
  CheckCircle2,
  XCircle,
  ArrowUpCircle,
  Eye,
} from "lucide-react";
import { getAlertById, updateAlert, ApiError } from "@/lib/api";
import type { AlertResponse } from "@/lib/api";

/** OWASP Agentic Top 10 human-readable labels. */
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

const severityColors: Record<string, string> = {
  critical: "bg-red-500 text-white border-red-500",
  high: "bg-orange-500 text-white border-orange-500",
  medium: "bg-yellow-500 text-black border-yellow-500",
  low: "bg-blue-500 text-white border-blue-500",
  info: "bg-gray-500 text-white border-gray-500",
};

const railTypeColors: Record<string, string> = {
  input: "bg-purple-500/20 text-purple-300 border-purple-500",
  output: "bg-cyan-500/20 text-cyan-300 border-cyan-500",
  execution: "bg-red-500/20 text-red-300 border-red-500",
  network: "bg-blue-500/20 text-blue-300 border-blue-500",
  filesystem: "bg-green-500/20 text-green-300 border-green-500",
};

interface ProcessInfo {
  pid: number;
  command: string;
  parentProcess: string;
  user: string;
}

interface NetworkContext {
  remoteIp: string;
  port: number;
  protocol: string;
  bytesTransferred: number;
  direction: string;
}

interface PolicyMatch {
  policyId: string;
  policyName: string;
  railType: string;
}

interface RelatedEvent {
  id: string;
  timestamp: string;
  type: string;
  severity: string;
  description: string;
}

function formatTimestamp(dateStr: string): string {
  return new Date(dateStr).toLocaleString();
}

export default function AlertDetailPage() {
  const params = useParams();
  const alertId = (params?.alertId as string) ?? "unknown";

  const [alert, setAlert] = useState<AlertResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [status, setStatus] = useState<string>("");

  useEffect(() => {
    let cancelled = false;

    async function fetchAlert() {
      setLoading(true);
      setError(null);
      setNotFound(false);
      try {
        const data = await getAlertById(alertId);
        if (!cancelled) {
          setAlert(data);
          setStatus(data.status);
        }
      } catch (err) {
        if (!cancelled) {
          if (err instanceof ApiError && err.status === 404) {
            setNotFound(true);
          } else {
            setError(
              err instanceof Error ? err.message : "Failed to load alert",
            );
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchAlert();
    return () => {
      cancelled = true;
    };
  }, [alertId]);

  async function handleAction(newStatus: string) {
    try {
      const updated = await updateAlert(alertId, newStatus);
      setStatus(updated.status);
    } catch {
      // Optimistic update on failure: still set local status so UI reflects intent
      setStatus(newStatus);
    }
  }

  // Extract rich context from metadata (may or may not exist)
  const metadata = alert?.metadata ?? {};
  const processInfo = metadata.processInfo as ProcessInfo | undefined;
  const networkContext = metadata.networkContext as NetworkContext | undefined;
  const owaspRisks = (metadata.owaspRisks as string[] | undefined) ?? [];
  const policyMatch = metadata.policyMatch as PolicyMatch | undefined;
  const relatedEvents =
    (metadata.relatedEvents as RelatedEvent[] | undefined) ?? [];
  const riskScore = (metadata.riskScore as number | undefined) ?? null;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20" data-testid="loading-state">
        <div className="text-center space-y-3">
          <Shield className="h-8 w-8 animate-pulse mx-auto text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Loading alert details...</p>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="flex items-center justify-center py-20" data-testid="not-found-state">
        <div className="text-center space-y-3">
          <XCircle className="h-8 w-8 mx-auto text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Alert not found</p>
          <Button variant="outline" size="sm" asChild>
            <a href="/monitor">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Monitor
            </a>
          </Button>
        </div>
      </div>
    );
  }

  if (error || !alert) {
    return (
      <div className="flex items-center justify-center py-20" data-testid="error-state">
        <div className="text-center space-y-3">
          <XCircle className="h-8 w-8 mx-auto text-red-400" />
          <p className="text-sm text-red-400">{error ?? "Failed to load alert"}</p>
          <Button variant="outline" size="sm" asChild>
            <a href="/monitor">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Monitor
            </a>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="outline" size="sm" asChild>
          <a href="/monitor">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Monitor
          </a>
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold tracking-tight">{alert.title}</h1>
          <p className="text-sm text-muted-foreground">Alert ID: {alert.id}</p>
        </div>
        <Badge className={severityColors[alert.severity] ?? ""}>
          {alert.severity}
        </Badge>
        <Badge variant="outline">{status}</Badge>
      </div>

      {/* Risk Score + OWASP Tags */}
      {(riskScore !== null || owaspRisks.length > 0) && (
        <div className="flex flex-wrap items-center gap-3">
          {riskScore !== null && (
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-red-400" />
              <span className="text-sm font-medium">Risk Score:</span>
              <div className="flex items-center gap-2">
                <div className="h-2 w-32 rounded-full bg-muted">
                  <div
                    className="h-2 rounded-full bg-red-500"
                    style={{ width: `${riskScore}%` }}
                    data-testid="risk-score-bar"
                  />
                </div>
                <span className="text-sm font-bold">{riskScore}/100</span>
              </div>
            </div>
          )}
          {riskScore !== null && owaspRisks.length > 0 && (
            <Separator orientation="vertical" className="h-6" />
          )}
          {owaspRisks.map((risk) => (
            <Badge
              key={risk}
              className="bg-amber-500/20 text-amber-300 border-amber-500"
            >
              {risk}: {OWASP_LABELS[risk] ?? risk}
            </Badge>
          ))}
        </div>
      )}

      {/* Description */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">
            <FileText className="mr-2 inline h-4 w-4" />
            Description
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-relaxed">{alert.description}</p>
          <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            Created: {formatTimestamp(alert.createdAt)}
          </div>
        </CardContent>
      </Card>

      {/* Policy Match */}
      {policyMatch && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">
              <Shield className="mr-2 inline h-4 w-4" />
              Policy Match
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium">
                {policyMatch.policyName}
              </span>
              <Badge className={railTypeColors[policyMatch.railType] ?? ""}>
                {policyMatch.railType} rail
              </Badge>
              <span className="text-xs text-muted-foreground">
                ID: {policyMatch.policyId}
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {/* Process Info */}
        {processInfo && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">
                <Cpu className="mr-2 inline h-4 w-4" />
                Process Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">PID</span>
                <span className="font-mono">{processInfo.pid}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Command</span>
                <span className="max-w-xs truncate font-mono text-xs">
                  {processInfo.command}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Parent</span>
                <span className="font-mono text-xs">
                  {processInfo.parentProcess}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">User</span>
                <span className="font-mono">{processInfo.user}</span>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Network Context */}
        {networkContext && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">
                <Globe className="mr-2 inline h-4 w-4" />
                Network Context
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Remote IP</span>
                <span className="font-mono">{networkContext.remoteIp}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Port</span>
                <span className="font-mono">{networkContext.port}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Protocol</span>
                <span>{networkContext.protocol}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Bytes Transferred</span>
                <span className="font-mono">
                  {networkContext.bytesTransferred.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Direction</span>
                <Badge variant="outline">{networkContext.direction}</Badge>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Related Events Timeline */}
      {relatedEvents.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">
              <Clock className="mr-2 inline h-4 w-4" />
              Related Events ({"\u00B1"}5 minutes)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {relatedEvents.map((event) => (
                <div
                  key={event.id}
                  className="flex items-start gap-3 rounded-md border p-3"
                >
                  <div
                    className={`mt-1 h-2 w-2 rounded-full ${
                      event.severity === "critical"
                        ? "bg-red-500"
                        : event.severity === "high"
                          ? "bg-orange-500"
                          : event.severity === "medium"
                            ? "bg-yellow-500"
                            : event.severity === "low"
                              ? "bg-blue-500"
                              : "bg-gray-500"
                    }`}
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-xs">
                        {event.type}
                      </Badge>
                      <Badge className={severityColors[event.severity] ?? ""}>
                        {event.severity}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm">{event.description}</p>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {formatTimestamp(event.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Action Buttons */}
      <Card>
        <CardContent className="flex flex-wrap gap-3 py-4">
          <Button
            variant="outline"
            onClick={() => handleAction("acknowledged")}
            disabled={status !== "open"}
          >
            <Eye className="mr-2 h-4 w-4" />
            Acknowledge
          </Button>
          <Button
            variant="outline"
            onClick={() => handleAction("dismissed")}
            disabled={status === "resolved" || status === "dismissed"}
          >
            <XCircle className="mr-2 h-4 w-4" />
            Dismiss
          </Button>
          <Button
            variant="outline"
            onClick={() => handleAction("resolved")}
            disabled={status === "resolved"}
          >
            <CheckCircle2 className="mr-2 h-4 w-4" />
            Resolve
          </Button>
          <Button
            variant="outline"
            onClick={() => handleAction("escalated")}
            disabled={status === "resolved"}
          >
            <ArrowUpCircle className="mr-2 h-4 w-4" />
            Escalate
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
