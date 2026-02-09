"use client";

import { useState, useEffect, useCallback } from "react";
import {
  getScan,
  getScanFindings,
  type ScanResponse,
  type FindingResponse,
  ApiError,
} from "@/lib/api";
import { mockFindings, mockScans, type Finding } from "@/lib/mock-data";

/** Map API finding shape to the mock Finding shape used by components. */
function toFinding(f: FindingResponse): Finding {
  return {
    id: f.id,
    title: f.title,
    severity: f.severity as Finding["severity"],
    file: f.filePath,
    line: f.lineNumber,
    engine: f.engine,
    owasp: f.owaspCategory ?? "",
    description: f.description,
  };
}

interface UseScanReturn {
  scan: ScanResponse | null;
  findings: Finding[];
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
}

export function useScan(id: string): UseScanReturn {
  const [scan, setScan] = useState<ScanResponse | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [scanData, findingsData] = await Promise.all([
        getScan(id),
        getScanFindings(id),
      ]);
      setScan(scanData);
      setFindings(findingsData.map(toFinding));
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Failed to fetch scan data";
      setError(message);
      // Fallback to mock data in development
      const mockScan = mockScans.find((s) => s.id === id);
      if (mockScan) {
        setScan({
          id: mockScan.id,
          repoUrl: mockScan.repoUrl,
          status: mockScan.status,
          findingsCount: mockScan.findingsCount,
          createdAt: mockScan.createdAt,
        });
        setFindings(mockFindings);
      }
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { scan, findings, isLoading, error, refetch: fetchData };
}
