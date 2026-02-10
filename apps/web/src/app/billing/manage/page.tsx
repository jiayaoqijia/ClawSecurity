"use client";

import { useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Crown,
  ArrowUpRight,
  ArrowDownRight,
  XCircle,
  RotateCcw,
  Loader2,
} from "lucide-react";
import { useSubscription } from "@/lib/hooks/use-subscription";
import {
  cancelSubscription,
  reactivateSubscription,
  changeSubscription,
  ApiError,
} from "@/lib/api";

function ManageSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-48" />
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-32" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-16 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

const tierNames: Record<string, string> = {
  free: "Free",
  pro: "Pro",
  enterprise: "Enterprise",
};

const tierPrices: Record<string, string> = {
  free: "$0/mo",
  pro: "$19/mo",
  enterprise: "$99/mo",
};

export default function ManageSubscriptionPage() {
  const { subscription, isLoading, isFreeTier, refetch } = useSubscription();
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const tier = subscription?.tier ?? "free";
  const isCanceled = subscription?.cancelAtPeriodEnd ?? false;

  async function handleCancel() {
    setError(null);
    setSuccess(null);
    setActionLoading("cancel");
    try {
      await cancelSubscription();
      setSuccess("Subscription will cancel at end of billing period.");
      refetch();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to cancel subscription",
      );
    } finally {
      setActionLoading(null);
    }
  }

  async function handleReactivate() {
    setError(null);
    setSuccess(null);
    setActionLoading("reactivate");
    try {
      await reactivateSubscription();
      setSuccess("Subscription reactivated.");
      refetch();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to reactivate subscription",
      );
    } finally {
      setActionLoading(null);
    }
  }

  async function handleChangeTier(newTier: string) {
    setError(null);
    setSuccess(null);
    setActionLoading(newTier);
    try {
      await changeSubscription(newTier);
      setSuccess(`Subscription changed to ${tierNames[newTier] ?? newTier}.`);
      refetch();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to change subscription",
      );
    } finally {
      setActionLoading(null);
    }
  }

  if (isLoading) {
    return <ManageSkeleton />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          Manage Subscription
        </h1>
        <p className="text-muted-foreground">
          Change, cancel, or reactivate your plan
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-600/50 bg-green-950/20 p-3 text-sm text-green-400">
          {success}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Crown className="h-5 w-5" />
            Current Plan
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-lg font-bold capitalize">{tier}</p>
              <p className="text-sm text-muted-foreground">
                {tierPrices[tier] ?? "$0/mo"}
              </p>
            </div>
            {isCanceled && (
              <Badge variant="outline" className="text-yellow-400">
                Cancels at period end
              </Badge>
            )}
            {!isCanceled && !isFreeTier && (
              <Badge variant="outline" className="text-green-400">
                Active
              </Badge>
            )}
          </div>

          {subscription?.currentPeriodEnd && !isFreeTier && (
            <p className="text-sm text-muted-foreground">
              Current period ends:{" "}
              {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
            </p>
          )}
        </CardContent>
      </Card>

      {!isFreeTier && (
        <Card>
          <CardHeader>
            <CardTitle>Change Plan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {tier === "pro" && (
              <Button
                className="w-full"
                disabled={actionLoading !== null}
                onClick={() => handleChangeTier("enterprise")}
              >
                {actionLoading === "enterprise" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <ArrowUpRight className="mr-2 h-4 w-4" />
                )}
                Upgrade to Enterprise ($99/mo)
              </Button>
            )}
            {tier === "enterprise" && (
              <Button
                className="w-full"
                variant="outline"
                disabled={actionLoading !== null}
                onClick={() => handleChangeTier("pro")}
              >
                {actionLoading === "pro" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <ArrowDownRight className="mr-2 h-4 w-4" />
                )}
                Downgrade to Pro ($19/mo)
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Subscription Actions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {isFreeTier && (
            <Button asChild>
              <Link href="/pricing">
                <ArrowUpRight className="mr-2 h-4 w-4" />
                View Plans
              </Link>
            </Button>
          )}

          {!isFreeTier && isCanceled && (
            <Button
              disabled={actionLoading !== null}
              onClick={handleReactivate}
            >
              {actionLoading === "reactivate" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="mr-2 h-4 w-4" />
              )}
              Reactivate Subscription
            </Button>
          )}

          {!isFreeTier && !isCanceled && (
            <Button
              variant="destructive"
              disabled={actionLoading !== null}
              onClick={handleCancel}
            >
              {actionLoading === "cancel" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <XCircle className="mr-2 h-4 w-4" />
              )}
              Cancel Subscription
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
