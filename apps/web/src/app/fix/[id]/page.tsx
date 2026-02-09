"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { SeverityBadge } from "@/components/severity-badge";
import { DiffViewer } from "@/components/diff-viewer";
import { CreditCard, Wallet, FileCode, DollarSign, Loader2 } from "lucide-react";
import { purchaseFix, ApiError } from "@/lib/api";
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
  const params = useParams<{ id: string }>();
  const [isPaying, setIsPaying] = useState<"stripe" | "crypto" | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [paid, setPaid] = useState(false);

  // Use mock data with fallback; will be replaced with useFix hook when API supports listing fixes
  const fix = mockFix;
  const finding = mockFindings.find((f) => f.id === fix.findingId);

  async function handlePurchase(method: "stripe" | "crypto") {
    setPayError(null);
    setIsPaying(method);
    try {
      await purchaseFix(params.id, method);
      setPaid(true);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Payment failed. Please try again.";
      setPayError(message);
    } finally {
      setIsPaying(null);
    }
  }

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
          <DiffViewer
            oldCode={fix.oldCode}
            newCode={fix.newCode}
            fileName={finding?.file ?? "unknown"}
          />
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

          {payError && (
            <p className="mt-3 text-sm text-destructive">{payError}</p>
          )}

          {paid ? (
            <div className="mt-6 rounded-lg border border-green-600/50 bg-green-950/20 p-4 text-center text-sm text-green-400">
              Payment successful! Your fix patch is ready.
            </div>
          ) : (
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <Button
                className="w-full"
                size="lg"
                disabled={isPaying !== null}
                onClick={() => handlePurchase("stripe")}
              >
                {isPaying === "stripe" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <CreditCard className="mr-2 h-4 w-4" />
                )}
                Pay with Stripe
              </Button>
              <Button
                variant="outline"
                className="w-full"
                size="lg"
                disabled={isPaying !== null}
                onClick={() => handlePurchase("crypto")}
              >
                {isPaying === "crypto" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Wallet className="mr-2 h-4 w-4" />
                )}
                Pay with USDC
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
