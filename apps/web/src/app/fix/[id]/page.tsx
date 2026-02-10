"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { SeverityBadge } from "@/components/severity-badge";
import { DiffViewer } from "@/components/diff-viewer";
import { FileCode, Download, Lock, ArrowUpRight } from "lucide-react";
import { useSubscription } from "@/lib/hooks/use-subscription";
import { mockFix, mockFindings } from "@/lib/mock-data";

function FixSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-64" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-48" />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-32" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-48 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

export default function FixPreviewPage() {
  useParams<{ id: string }>();
  const { subscription, usage, isFreeTier } = useSubscription();

  const fix = mockFix;
  const finding = mockFindings.find((f) => f.id === fix.findingId);

  const tier = subscription?.tier ?? "free";
  const isEnterprise = tier === "enterprise";
  const isPro = tier === "pro";
  const fixesUsed = usage?.fixesUsedThisMonth ?? 0;
  const fixesLimit = isPro ? 5 : 0;
  const limitReached = isPro && usage !== null && usage.fixesRemaining <= 0;

  if (!fix) {
    return <FixSkeleton />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Fix Preview</h1>
        <p className="text-muted-foreground">{fix.title}</p>
      </div>

      {finding && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">{finding.title}</CardTitle>
              <SeverityBadge severity={finding.severity} />
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {finding.description}
            </p>
            <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <FileCode className="h-3 w-3" />
                {finding.file}:{finding.line}
              </span>
              <Badge variant="outline" className="text-[10px]">
                {finding.owasp}
              </Badge>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Code Diff</CardTitle>
        </CardHeader>
        <CardContent>
          {isFreeTier ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-dashed border-muted-foreground/25 bg-muted/50 p-8 text-center">
                <Lock className="mx-auto h-8 w-8 text-muted-foreground" />
                <p className="mt-3 text-sm font-medium">
                  Diff preview is available for Pro and Enterprise subscribers
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Upgrade to unlock automated fix patches for your vulnerabilities
                </p>
              </div>
              <DiffViewer
                oldCode={fix.oldCode}
                newCode={fix.oldCode}
                fileName={finding?.file ?? "unknown"}
              />
            </div>
          ) : (
            <DiffViewer
              oldCode={fix.oldCode}
              newCode={fix.newCode}
              fileName={finding?.file ?? "unknown"}
            />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Access Fix Patch</CardTitle>
        </CardHeader>
        <CardContent>
          {isFreeTier && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Upgrade to Pro to unlock automated fix patches for your
                vulnerabilities.
              </p>
              <Button asChild>
                <Link href="/pricing">
                  <ArrowUpRight className="mr-2 h-4 w-4" />
                  Upgrade to Pro to unlock fixes
                </Link>
              </Button>
            </div>
          )}

          {isPro && !limitReached && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">
                  Usage this month
                </span>
                <span className="font-mono">{fixesUsed}/{fixesLimit} fixes used</span>
              </div>
              <Button className="w-full" size="lg">
                <Download className="mr-2 h-4 w-4" />
                Download Patch
              </Button>
            </div>
          )}

          {isPro && limitReached && (
            <div className="space-y-4">
              <div className="rounded-lg border border-yellow-600/50 bg-yellow-950/20 p-4 text-center text-sm text-yellow-400">
                Fix limit reached ({fixesUsed}/{fixesLimit} used this month).
              </div>
              <Button asChild variant="outline">
                <Link href="/pricing">
                  <ArrowUpRight className="mr-2 h-4 w-4" />
                  Upgrade to Enterprise for unlimited fixes
                </Link>
              </Button>
            </div>
          )}

          {isEnterprise && (
            <Button className="w-full" size="lg">
              <Download className="mr-2 h-4 w-4" />
              Download Patch
            </Button>
          )}
        </CardContent>
      </Card>

      <p className="text-center text-xs text-muted-foreground/60">
        Review all patches carefully in a development environment before applying.
        Patches are suggestions only and may introduce new issues. Use at your own risk.
      </p>
    </div>
  );
}
