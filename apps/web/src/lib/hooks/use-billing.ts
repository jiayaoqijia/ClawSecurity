"use client";

import { useState, useEffect, useCallback } from "react";
import {
  getBillingStats,
  getBillingHistory,
  type BillingStatsResponse,
  type BillingHistoryItem,
  ApiError,
} from "@/lib/api";

interface UseBillingStatsReturn {
  stats: BillingStatsResponse | null;
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
}

export function useBillingStats(): UseBillingStatsReturn {
  const [stats, setStats] = useState<BillingStatsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getBillingStats();
      setStats(data);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Failed to fetch billing stats";
      setError(message);
      setStats(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { stats, isLoading, error, refetch: fetchData };
}

interface UseBillingHistoryOpts {
  days?: number;
  method?: string;
}

interface UseBillingHistoryReturn {
  history: BillingHistoryItem[];
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
}

export function useBillingHistory(
  opts: UseBillingHistoryOpts = {},
): UseBillingHistoryReturn {
  const [history, setHistory] = useState<BillingHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getBillingHistory({
        days: opts.days,
        method: opts.method,
      });
      setHistory(data);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Failed to fetch billing history";
      setError(message);
      setHistory([]);
    } finally {
      setIsLoading(false);
    }
  }, [opts.days, opts.method]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { history, isLoading, error, refetch: fetchData };
}
