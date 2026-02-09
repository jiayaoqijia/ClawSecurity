"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { API_BASE } from "@/lib/api";

export interface ScanStreamEvent {
  type: string;
  scanId: string;
  data: unknown;
}

interface UseScanStreamReturn {
  events: ScanStreamEvent[];
  status: "connecting" | "connected" | "disconnected";
  isConnected: boolean;
}

const MAX_RETRIES = 6;
const BASE_DELAY_MS = 1000;

export function useScanStream(scanId: string | null): UseScanStreamReturn {
  const [events, setEvents] = useState<ScanStreamEvent[]>([]);
  const [status, setStatus] = useState<UseScanStreamReturn["status"]>("disconnected");
  const wsRef = useRef<WebSocket | null>(null);
  const retriesRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cleanup = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!scanId) {
      cleanup();
      setStatus("disconnected");
      setEvents([]);
      return;
    }

    function connect() {
      cleanup();
      setStatus("connecting");

      const wsBase = API_BASE.replace(/^http/, "ws");
      const ws = new WebSocket(
        `${wsBase}/api/v1/stream/${encodeURIComponent(scanId!)}`,
      );
      wsRef.current = ws;

      ws.addEventListener("open", () => {
        retriesRef.current = 0;
        setStatus("connected");
      });

      ws.addEventListener("message", (e) => {
        try {
          const event = JSON.parse(e.data as string) as ScanStreamEvent;
          setEvents((prev) => [...prev, event]);
        } catch {
          // ignore malformed messages
        }
      });

      ws.addEventListener("close", () => {
        setStatus("disconnected");
        if (retriesRef.current < MAX_RETRIES) {
          const delay = BASE_DELAY_MS * 2 ** retriesRef.current;
          retriesRef.current += 1;
          timerRef.current = setTimeout(connect, delay);
        }
      });

      ws.addEventListener("error", () => {
        // error always followed by close, so reconnect handled there
      });
    }

    connect();

    return cleanup;
  }, [scanId, cleanup]);

  return { events, status, isConnected: status === "connected" };
}
