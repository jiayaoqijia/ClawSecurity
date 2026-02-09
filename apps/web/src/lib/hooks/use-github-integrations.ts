"use client";

import { useState, useEffect, useCallback } from "react";
import {
  getGithubIntegrations,
  addGithubIntegration as apiAddIntegration,
  removeGithubIntegration as apiRemoveIntegration,
  ApiError,
} from "@/lib/api";
import type { GithubIntegration } from "@/lib/types";

interface UseGithubIntegrationsReturn {
  integrations: GithubIntegration[];
  addIntegration: (repoUrl: string) => Promise<void>;
  removeIntegration: (id: string) => Promise<void>;
  loading: boolean;
  error: string | null;
}

export function useGithubIntegrations(): UseGithubIntegrationsReturn {
  const [integrations, setIntegrations] = useState<GithubIntegration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getGithubIntegrations();
      setIntegrations(data);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Failed to fetch GitHub integrations";
      setError(message);
      setIntegrations([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const addIntegration = useCallback(
    async (repoUrl: string) => {
      setError(null);
      try {
        const created = await apiAddIntegration(repoUrl);
        setIntegrations((prev) => [...prev, created]);
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : "Failed to add GitHub integration";
        setError(message);
      }
    },
    [],
  );

  const removeIntegration = useCallback(
    async (id: string) => {
      setError(null);
      try {
        await apiRemoveIntegration(id);
        setIntegrations((prev) => prev.filter((i) => i.id !== id));
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : "Failed to remove GitHub integration";
        setError(message);
      }
    },
    [],
  );

  return { integrations, addIntegration, removeIntegration, loading, error };
}
