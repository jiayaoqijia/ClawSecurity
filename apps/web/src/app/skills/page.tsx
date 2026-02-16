"use client";

import { useState, useEffect, useCallback, Fragment } from "react";
import { Card, CardContent } from "@/components/ui/card";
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
  ShieldCheck,
  ShieldAlert,
  ShieldX,
  ShieldQuestion,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  XCircle,
} from "lucide-react";
import { getSkillScans, type SkillScanResponse } from "@/lib/api";

const trustColors: Record<string, string> = {
  trusted: "bg-green-600 text-white border-green-600",
  verified: "bg-blue-500 text-white border-blue-500",
  unknown: "bg-yellow-500 text-black border-yellow-500",
  blocked: "bg-red-600 text-white border-red-600",
};

const trustIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  trusted: ShieldCheck,
  verified: ShieldCheck,
  unknown: ShieldQuestion,
  blocked: ShieldX,
};

const integrityConfig: Record<
  string,
  { icon: React.ComponentType<{ className?: string }>; label: string; className: string }
> = {
  verified: { icon: CheckCircle2, label: "Verified", className: "text-green-500" },
  drift_detected: { icon: AlertTriangle, label: "Drift Detected", className: "text-yellow-500" },
  failed: { icon: XCircle, label: "Failed", className: "text-red-500" },
  no_baseline: { icon: ShieldAlert, label: "No Baseline", className: "text-muted-foreground" },
};

const severityColors: Record<string, string> = {
  critical: "bg-red-500 text-white border-red-500",
  high: "bg-orange-500 text-white border-orange-500",
  medium: "bg-yellow-500 text-black border-yellow-500",
  low: "bg-blue-500 text-white border-blue-500",
};

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function SkillsPage() {
  const [skills, setSkills] = useState<SkillScanResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedSkill, setExpandedSkill] = useState<string | null>(null);

  const loadSkills = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getSkillScans();
      setSkills(Array.isArray(data) ? data : []);
    } catch {
      setSkills([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSkills();
  }, [loadSkills]);

  function toggleExpand(skillName: string) {
    setExpandedSkill((prev) => (prev === skillName ? null : skillName));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Skill Security</h1>
        <p className="text-muted-foreground">
          Monitor skill integrity, trust levels, and scan findings
        </p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : skills.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <ShieldCheck className="mb-4 h-12 w-12 text-muted-foreground" />
            <p className="text-muted-foreground">No skill scans found</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableHead>Skill</TableHead>
                <TableHead>Trust Level</TableHead>
                <TableHead>Last Scan</TableHead>
                <TableHead>Findings</TableHead>
                <TableHead>Integrity</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {skills.map((skill) => {
                const TrustIcon = trustIcons[skill.trustLevel] ?? ShieldQuestion;
                const integrity = integrityConfig[skill.integrityStatus] ?? integrityConfig["no_baseline"];
                const IntegrityIcon = integrity.icon;

                return (
                  <Fragment key={skill.skillName}>
                    <TableRow
                      className="cursor-pointer"
                      onClick={() => toggleExpand(skill.skillName)}
                    >
                      <TableCell>
                        {expandedSkill === skill.skillName ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <TrustIcon className="h-4 w-4" />
                          <span className="font-medium">{skill.skillName}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge className={trustColors[skill.trustLevel] ?? ""}>
                          {skill.trustLevel}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDate(skill.scannedAt)}
                      </TableCell>
                      <TableCell>
                        {skill.findings.length > 0 ? (
                          <Badge className="bg-red-500 text-white border-red-500">
                            {skill.findings.length}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">0</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className={`flex items-center gap-1 ${integrity.className}`}>
                          <IntegrityIcon className="h-4 w-4" />
                          <span className="text-xs">{integrity.label}</span>
                        </div>
                      </TableCell>
                    </TableRow>
                    {expandedSkill === skill.skillName && (
                      <TableRow>
                        <TableCell colSpan={6}>
                          <div className="space-y-4 p-4">
                            <div>
                              <h4 className="mb-1 text-sm font-semibold">Path</h4>
                              <p className="font-mono text-xs text-muted-foreground">
                                {skill.skillPath}
                              </p>
                            </div>

                            {skill.findings.length > 0 && (
                              <div>
                                <h4 className="mb-2 text-sm font-semibold">
                                  Findings ({skill.findings.length})
                                </h4>
                                <div className="space-y-2">
                                  {skill.findings.map((finding) => (
                                    <div
                                      key={finding.id}
                                      className="flex items-start gap-3 rounded-md border p-3"
                                    >
                                      <Badge
                                        className={
                                          severityColors[finding.severity] ?? ""
                                        }
                                      >
                                        {finding.severity}
                                      </Badge>
                                      <div className="flex-1">
                                        <p className="text-sm font-medium">
                                          {finding.description}
                                        </p>
                                        <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                                          <span>{finding.file}</span>
                                          {finding.line != null && (
                                            <span>line {finding.line}</span>
                                          )}
                                          <Badge variant="outline">
                                            {finding.category}
                                          </Badge>
                                        </div>
                                        {finding.evidence && (
                                          <pre className="mt-2 rounded bg-muted p-2 font-mono text-xs">
                                            {finding.evidence}
                                          </pre>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {skill.checksums.length > 0 && (
                              <div>
                                <h4 className="mb-2 text-sm font-semibold">
                                  File Checksums
                                </h4>
                                <div className="space-y-1">
                                  {skill.checksums.map((cs) => (
                                    <div
                                      key={cs.filePath}
                                      className="flex items-center gap-2 text-xs"
                                    >
                                      <Badge
                                        variant="outline"
                                        className={
                                          cs.status === "match"
                                            ? "border-green-500 text-green-500"
                                            : cs.status === "mismatch"
                                              ? "border-red-500 text-red-500"
                                              : ""
                                        }
                                      >
                                        {cs.status}
                                      </Badge>
                                      <span className="font-mono text-muted-foreground">
                                        {cs.filePath}
                                      </span>
                                      <span className="truncate font-mono text-muted-foreground">
                                        {cs.sha256.slice(0, 16)}...
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
