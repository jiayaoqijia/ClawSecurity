"use client";

import { useState, useEffect, useCallback } from "react";
import {
  getBillingStats,
  getBillingHistory,
  type BillingStatsResponse,
  type BillingHistoryItem,
  ApiError,
} from "@/lib/api";

// Mock fallback data for when the API is unavailable
const mockStats: BillingStatsResponse = {
  totalSpent: 0.44,
  totalLoc: 44,
  paymentCount: 3,
  averageRate: 0.01,
};

const mockHistory: BillingHistoryItem[] = [
  {
    id: "p1",
    fixId: "fix-001",
    amount: 0.08,
    method: "stripe",
    status: "completed",
    createdAt: "2026-02-09T00:00:00.000Z",
  },
  {
    id: "p2",
    fixId: "fix-002",
    amount: 0.12,
    method: "crypto",
    status: "completed",
    createdAt: "2026-02-08T00:00:00.000Z",
  },
  {
    id: "p3",
    fixId: "fix-003",
    amount: 0.24,
    method: "stripe",
    status: "completed",
    createdAt: "2026-02-07T00:00:00.000Z",
  },
];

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
      setStats(mockStats);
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
      // Filter mock data to match opts
      let filtered = mockHistory;
      if (opts.method) {
        filtered = filtered.filter((p) => p.method === opts.method);
      }
      if (opts.days) {
        const since = new Date();
        since.setDate(since.getDate() - opts.days);
        filtered = filtered.filter((p) => new Date(p.createdAt) >= since);
      }
      setHistory(filtered);
    } finally {
      setIsLoading(false);
    }
  }, [opts.days, opts.method]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { history, isLoading, error, refetch: fetchData };
}
