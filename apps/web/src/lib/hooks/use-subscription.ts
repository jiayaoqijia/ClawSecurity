"use client";

import { useState, useEffect, useCallback } from "react";
import {
  getSubscription,
  type SubscriptionResponse,
  type UsageSummaryResponse,
  ApiError,
} from "@/lib/api";

const mockSubscription: SubscriptionResponse = {
  id: "sub_mock",
  userId: "user_mock",
  tier: "free",
  status: "active",
  paymentMethod: null,
  stripeSubscriptionId: null,
  stripeCustomerId: null,
  cryptoWalletAddress: null,
  currentPeriodStart: new Date().toISOString(),
  currentPeriodEnd: new Date(Date.now() + 30 * 86400000).toISOString(),
  cancelAtPeriodEnd: false,
  fixesUsedThisMonth: 0,
  usageResetAt: new Date(Date.now() + 30 * 86400000).toISOString(),
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const mockUsage: UsageSummaryResponse = {
  fixesUsedThisMonth: 0,
  fixesRemaining: 0,
  scansThisMonth: 0,
  periodEnd: new Date(Date.now() + 30 * 86400000).toISOString(),
};

interface UseSubscriptionReturn {
  subscription: SubscriptionResponse | null;
  usage: UsageSummaryResponse | null;
  isLoading: boolean;
  error: string | null;
  isFreeTier: boolean;
  canAccessFixes: boolean;
  refetch: () => void;
}

export function useSubscription(): UseSubscriptionReturn {
  const [subscription, setSubscription] =
    useState<SubscriptionResponse | null>(null);
  const [usage, setUsage] = useState<UsageSummaryResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getSubscription();
      setSubscription(data.subscription);
      setUsage(data.usage);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Failed to fetch subscription";
      setError(message);
      setSubscription(mockSubscription);
      setUsage(mockUsage);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const tier = subscription?.tier ?? "free";
  const isFreeTier = tier === "free";
  const canAccessFixes =
    !isFreeTier &&
    (tier === "enterprise" ||
      (usage !== null && usage.fixesRemaining > 0));

  return {
    subscription,
    usage,
    isLoading,
    error,
    isFreeTier,
    canAccessFixes,
    refetch: fetchData,
  };
}
