"use client";

import { useState, useEffect, useCallback } from "react";
import {
  listSchedules,
  createSchedule as apiCreateSchedule,
  updateSchedule as apiUpdateSchedule,
  deleteSchedule as apiDeleteSchedule,
  ApiError,
} from "@/lib/api";
import type { Schedule } from "@/lib/types";

interface UseSchedulesReturn {
  schedules: Schedule[];
  createSchedule: (data: {
    repoUrl: string;
    cronExpression: string;
    engines?: string[];
  }) => Promise<void>;
  updateSchedule: (
    id: string,
    data: Partial<{ cronExpression: string; engines: string[]; enabled: boolean }>,
  ) => Promise<void>;
  deleteSchedule: (id: string) => Promise<void>;
  loading: boolean;
  error: string | null;
}

export function useSchedules(): UseSchedulesReturn {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listSchedules();
      setSchedules(data);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Failed to fetch schedules";
      setError(message);
      setSchedules([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const createSchedule = useCallback(
    async (data: {
      repoUrl: string;
      cronExpression: string;
      engines?: string[];
    }) => {
      setError(null);
      try {
        const created = await apiCreateSchedule(data);
        setSchedules((prev) => [...prev, created]);
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : "Failed to create schedule";
        setError(message);
      }
    },
    [],
  );

  const updateSchedule = useCallback(
    async (
      id: string,
      data: Partial<{ cronExpression: string; engines: string[]; enabled: boolean }>,
    ) => {
      setError(null);
      try {
        const updated = await apiUpdateSchedule(id, data);
        setSchedules((prev) =>
          prev.map((s) => (s.id === id ? updated : s)),
        );
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : "Failed to update schedule";
        setError(message);
      }
    },
    [],
  );

  const deleteSchedule = useCallback(
    async (id: string) => {
      setError(null);
      try {
        await apiDeleteSchedule(id);
        setSchedules((prev) => prev.filter((s) => s.id !== id));
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : "Failed to delete schedule";
        setError(message);
      }
    },
    [],
  );

  return { schedules, createSchedule, updateSchedule, deleteSchedule, loading, error };
}
