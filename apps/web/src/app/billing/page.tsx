"use client";

import { useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  CreditCard,
  Wallet,
  Receipt,
  Download,
  Filter,
  Crown,
  BarChart3,
  CalendarDays,
} from "lucide-react";
import { useSubscription } from "@/lib/hooks/use-subscription";
import { useBillingHistory } from "@/lib/hooks/use-billing";
import type { BillingHistoryItem } from "@/lib/api";

function exportCsv(history: BillingHistoryItem[]) {
  const header = "ID,Fix ID,Amount,Method,Status,Date";
  const rows = history.map(
    (p) =>
      `${p.id},${p.fixId},${p.amount.toFixed(2)},${p.method},${p.status},${p.createdAt}`,
  );
  const csv = [header, ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "clawsec-billing-history.csv";
  a.click();
  URL.revokeObjectURL(url);
}

function StatsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <Card key={i}>
          <CardHeader className="pb-2">
            <Skeleton className="h-4 w-24" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-8 w-16" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function HistorySkeleton() {
  return (
    <div className="space-y-0">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i}>
          <div className="flex items-center justify-between py-3">
            <div className="space-y-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-32" />
            </div>
            <div className="flex items-center gap-3">
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-4 w-12" />
            </div>
          </div>
          {i < 2 && <Separator />}
        </div>
      ))}
    </div>
  );
}

const tierPrices: Record<string, string> = {
  free: "$0/mo",
  pro: "$19/mo",
  enterprise: "$99/mo",
};

const methodLabels: Record<string, string> = {
  all: "All Methods",
  stripe: "Stripe",
  crypto: "USDC",
};

export default function BillingPage() {
  const [days, setDays] = useState<number | undefined>(undefined);
  const [method, setMethod] = useState<string | undefined>(undefined);

  const { subscription, usage, isLoading: subLoading } = useSubscription();
  const { history, isLoading: historyLoading } = useBillingHistory({
    days,
    method,
  });

  const daysValue = days?.toString() ?? "all";
  const tier = subscription?.tier ?? "free";
  const isFreeTier = tier === "free";
  const isPro = tier === "pro";
  const isEnterprise = tier === "enterprise";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Billing</h1>
          <p className="text-muted-foreground">
            Subscription and payment history
          </p>
        </div>
        {!isFreeTier && (
          <Button variant="outline" asChild>
            <Link href="/billing/manage">Manage Subscription</Link>
          </Button>
        )}
      </div>

      {subLoading ? (
        <StatsSkeleton />
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-medium">
                <Crown className="h-4 w-4" />
                Current Plan
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold capitalize">{tier}</div>
              <p className="text-sm text-muted-foreground">
                {tierPrices[tier] ?? "$0/mo"}
              </p>
              {subscription?.cancelAtPeriodEnd && (
                <Badge variant="outline" className="mt-2 text-yellow-400">
                  Cancels at period end
                </Badge>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-medium">
                <BarChart3 className="h-4 w-4" />
                Usage
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {isFreeTier
                  ? "\u2014"
                  : isEnterprise
                    ? "Unlimited"
                    : `${usage?.fixesUsedThisMonth ?? 0}/5`}
              </div>
              <p className="text-sm text-muted-foreground">
                {isFreeTier
                  ? "No fix access"
                  : isEnterprise
                    ? "Fixes this month"
                    : "Fixes used this month"}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-medium">
                <CalendarDays className="h-4 w-4" />
                Next Billing
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {isFreeTier
                  ? "Free"
                  : subscription?.currentPeriodEnd
                    ? new Date(
                        subscription.currentPeriodEnd,
                      ).toLocaleDateString()
                    : "\u2014"}
              </div>
              <p className="text-sm text-muted-foreground">
                {isFreeTier ? "No billing" : "Next renewal date"}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="flex items-center gap-2">
              <Receipt className="h-5 w-5" />
              Payment History
            </CardTitle>
            <div className="flex items-center gap-2">
              <Tabs
                value={daysValue}
                onValueChange={(v) =>
                  setDays(v === "all" ? undefined : parseInt(v, 10))
                }
              >
                <TabsList>
                  <TabsTrigger value="all">All</TabsTrigger>
                  <TabsTrigger value="7">7d</TabsTrigger>
                  <TabsTrigger value="30">30d</TabsTrigger>
                  <TabsTrigger value="90">90d</TabsTrigger>
                </TabsList>
              </Tabs>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-1">
                    <Filter className="h-3 w-3" />
                    {methodLabels[method ?? "all"]}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setMethod(undefined)}>
                    All Methods
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setMethod("stripe")}>
                    Stripe
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setMethod("crypto")}>
                    USDC
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                variant="outline"
                size="sm"
                className="gap-1"
                onClick={() => exportCsv(history)}
                disabled={history.length === 0}
              >
                <Download className="h-3 w-3" />
                Export CSV
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {historyLoading ? (
            <HistorySkeleton />
          ) : history.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No payments found for the selected filters.
            </p>
          ) : (
            <div className="space-y-0">
              {history.map((payment, i) => (
                <div key={payment.id}>
                  <div className="flex items-center justify-between py-3">
                    <div className="space-y-1">
                      <p className="text-sm font-medium">
                        Subscription{" "}
                        {payment.fixId.slice(0, 8)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(payment.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant="outline" className="gap-1">
                        {payment.method === "stripe" ? (
                          <CreditCard className="h-3 w-3" />
                        ) : (
                          <Wallet className="h-3 w-3" />
                        )}
                        {payment.method === "stripe" ? "Stripe" : "USDC"}
                      </Badge>
                      <span className="font-mono text-sm font-medium">
                        ${payment.amount.toFixed(2)}
                      </span>
                    </div>
                  </div>
                  {i < history.length - 1 && <Separator />}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
