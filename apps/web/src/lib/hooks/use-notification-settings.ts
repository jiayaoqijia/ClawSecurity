"use client";

import { useState, useEffect, useCallback } from "react";
import {
  getNotificationSettings,
  updateNotificationSettings as apiUpdateSettings,
  ApiError,
} from "@/lib/api";
import type { NotificationSettings } from "@/lib/types";

interface UseNotificationSettingsReturn {
  settings: NotificationSettings | null;
  updateSettings: (data: Partial<NotificationSettings>) => Promise<void>;
  loading: boolean;
  error: string | null;
}

export function useNotificationSettings(): UseNotificationSettingsReturn {
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getNotificationSettings();
      setSettings(data);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Failed to fetch notification settings";
      setError(message);
      setSettings(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const updateSettings = useCallback(
    async (data: Partial<NotificationSettings>) => {
      setError(null);
      try {
        const updated = await apiUpdateSettings(data);
        setSettings(updated);
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : "Failed to update notification settings";
        setError(message);
      }
    },
    [],
  );

  return { settings, updateSettings, loading, error };
}
