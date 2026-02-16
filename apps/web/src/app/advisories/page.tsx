"use client";

import { useState, useEffect, useCallback, Fragment } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
  Shield,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Loader2,
  ExternalLink,
} from "lucide-react";
import {
  getAdvisories,
  pollAdvisories,
  type AdvisoryResponse,
} from "@/lib/api";

const PAGE_SIZE = 10;

const severityColors: Record<string, string> = {
  critical: "bg-red-500 text-white border-red-500",
  high: "bg-orange-500 text-white border-orange-500",
  medium: "bg-yellow-500 text-black border-yellow-500",
  low: "bg-blue-500 text-white border-blue-500",
};

const typeLabels: Record<string, string> = {
  cve: "CVE",
  vulnerable_skill: "Vulnerable Skill",
  prompt_injection: "Prompt Injection",
  tampering_attempt: "Tampering",
};

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function AdvisoriesPage() {
  const [advisories, setAdvisories] = useState<AdvisoryResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [polling, setPolling] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [filters, setFilters] = useState({ severity: "all", type: "all" });

  const loadAdvisories = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = {
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      };
      if (filters.severity !== "all") params["severity"] = filters.severity;
      if (filters.type !== "all") params["type"] = filters.type;
      const data = await getAdvisories(
        params as Parameters<typeof getAdvisories>[0],
      );
      setAdvisories(Array.isArray(data) ? data : []);
    } catch {
      setAdvisories([]);
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    void loadAdvisories();
  }, [loadAdvisories]);

  async function handlePoll() {
    setPolling(true);
    try {
      await pollAdvisories();
      void loadAdvisories();
    } catch {
      // ignore
    } finally {
      setPolling(false);
    }
  }

  function toggleExpand(id: string) {
    setExpandedId((prev) => (prev === id ? null : id));
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Security Advisories
          </h1>
          <p className="text-muted-foreground">
            Track CVEs, vulnerable skills, and threat intelligence
          </p>
        </div>
        <Button onClick={handlePoll} disabled={polling}>
          {polling ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="mr-2 h-4 w-4" />
          )}
          Poll Now
        </Button>
      </div>

      <div className="flex gap-3">
        <select
          className="rounded-md border bg-background px-3 py-2 text-sm"
          value={filters.severity}
          onChange={(e) => {
            setFilters((f) => ({ ...f, severity: e.target.value }));
            setPage(0);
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
          value={filters.type}
          onChange={(e) => {
            setFilters((f) => ({ ...f, type: e.target.value }));
            setPage(0);
          }}
        >
          <option value="all">All Types</option>
          <option value="cve">CVE</option>
          <option value="vulnerable_skill">Vulnerable Skill</option>
          <option value="prompt_injection">Prompt Injection</option>
          <option value="tampering_attempt">Tampering</option>
        </select>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : advisories.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Shield className="mb-4 h-12 w-12 text-muted-foreground" />
            <p className="text-muted-foreground">No advisories found</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableHead>Severity</TableHead>
                <TableHead>ID</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>CVSS</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {advisories.map((adv) => (
                <Fragment key={adv.id}>
                  <TableRow
                    className="cursor-pointer"
                    onClick={() => toggleExpand(adv.id)}
                  >
                    <TableCell>
                      {expandedId === adv.id ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={severityColors[adv.severity] ?? ""}
                      >
                        {adv.severity}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {adv.id.slice(0, 12)}
                    </TableCell>
                    <TableCell className="font-medium">{adv.title}</TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {typeLabels[adv.type] ?? adv.type}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {adv.cvssScore != null ? adv.cvssScore.toFixed(1) : "-"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDate(adv.createdAt)}
                    </TableCell>
                    <TableCell className="text-xs">{adv.action}</TableCell>
                  </TableRow>
                  {expandedId === adv.id && (
                    <TableRow>
                      <TableCell colSpan={8}>
                        <div className="space-y-3 p-4">
                          <div>
                            <h4 className="mb-1 text-sm font-semibold">
                              Description
                            </h4>
                            <p className="text-sm text-muted-foreground">
                              {adv.description}
                            </p>
                          </div>
                          {adv.affectedSkills.length > 0 && (
                            <div>
                              <h4 className="mb-1 text-sm font-semibold">
                                Affected Skills
                              </h4>
                              <div className="flex flex-wrap gap-1">
                                {adv.affectedSkills.map((skill) => (
                                  <Badge key={skill} variant="outline">
                                    {skill}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          )}
                          {adv.nvdUrl && (
                            <div>
                              <a
                                href={adv.nvdUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                              >
                                View on NVD
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          )}
                          <div>
                            <h4 className="mb-1 text-sm font-semibold">
                              Remediation
                            </h4>
                            <p className="text-sm text-muted-foreground">
                              {adv.action}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          size="sm"
          disabled={page === 0}
          onClick={() => setPage((p) => Math.max(0, p - 1))}
        >
          <ChevronLeft className="mr-1 h-4 w-4" />
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={advisories.length < PAGE_SIZE}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
          <ChevronRight className="ml-1 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
