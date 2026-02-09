"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { SeverityBadge } from "@/components/severity-badge";
import { CreditCard, Wallet, FileCode, DollarSign } from "lucide-react";
import { mockFix, mockFindings } from "@/lib/mock-data";

function DiffViewer({
  oldCode,
  newCode,
}: {
  oldCode: string;
  newCode: string;
}) {
  const oldLines = oldCode.split("\n");
  const newLines = newCode.split("\n");

  return (
    <div className="grid grid-cols-2 gap-0 overflow-hidden rounded-lg border border-border font-mono text-xs">
      <div className="border-r border-border">
        <div className="bg-red-950/30 px-3 py-1.5 text-red-400">
          Before (vulnerable)
        </div>
        <div className="bg-card p-0">
          {oldLines.map((line, i) => (
            <div
              key={i}
              className="flex border-b border-border/50 last:border-b-0"
            >
              <span className="w-8 shrink-0 select-none px-2 py-0.5 text-right text-muted-foreground">
                {i + 1}
              </span>
              <pre className="flex-1 bg-red-950/10 px-2 py-0.5 text-red-300">
                {line}
              </pre>
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="bg-green-950/30 px-3 py-1.5 text-green-400">
          After (fixed)
        </div>
        <div className="bg-card p-0">
          {newLines.map((line, i) => (
            <div
              key={i}
              className="flex border-b border-border/50 last:border-b-0"
            >
              <span className="w-8 shrink-0 select-none px-2 py-0.5 text-right text-muted-foreground">
                {i + 1}
              </span>
              <pre className="flex-1 bg-green-950/10 px-2 py-0.5 text-green-300">
                {line}
              </pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function FixPreviewPage() {
  const fix = mockFix;
  const finding = mockFindings.find((f) => f.id === fix.findingId);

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
          <DiffViewer oldCode={fix.oldCode} newCode={fix.newCode} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5" />
            Price Quote
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Lines of code</span>
              <span className="font-mono">{fix.locCount} LOC</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Rate</span>
              <span className="font-mono">$0.01/LOC</span>
            </div>
            <Separator />
            <div className="flex items-center justify-between font-semibold">
              <span>Total</span>
              <span className="font-mono text-lg">
                ${fix.price.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <Button className="w-full" size="lg">
              <CreditCard className="mr-2 h-4 w-4" />
              Pay with Stripe
            </Button>
            <Button variant="outline" className="w-full" size="lg">
              <Wallet className="mr-2 h-4 w-4" />
              Pay with USDC
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
