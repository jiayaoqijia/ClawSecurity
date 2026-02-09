"use client";

import { useState, useEffect, useCallback } from "react";
import type { ScanResponse } from "@/lib/api";
import { ApiError, API_BASE } from "@/lib/api";
import { mockScans } from "@/lib/mock-data";

interface UseScansReturn {
  scans: ScanResponse[];
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
}

export function useScans(): UseScansReturn {
  const [scans, setScans] = useState<ScanResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/scan`, {
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new ApiError(
          (body as Record<string, string>).error ?? res.statusText,
          res.status,
        );
      }
      const data = (await res.json()) as ScanResponse[];
      setScans(data);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Failed to fetch scans";
      setError(message);
      // Fallback to mock data
      setScans(
        mockScans.map((s) => ({
          id: s.id,
          repoUrl: s.repoUrl,
          status: s.status,
          findingsCount: s.findingsCount,
          createdAt: s.createdAt,
        })),
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { scans, isLoading, error, refetch: fetchData };
}
