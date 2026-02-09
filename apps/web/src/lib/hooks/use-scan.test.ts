import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useScan } from "./use-scan";

const mockGetScan = vi.fn();
const mockGetScanFindings = vi.fn();

vi.mock("@/lib/api", () => ({
  getScan: (...args: unknown[]) => mockGetScan(...args),
  getScanFindings: (...args: unknown[]) => mockGetScanFindings(...args),
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  },
}));

describe("useScan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("starts with loading state", () => {
    mockGetScan.mockReturnValue(new Promise(() => {}));
    mockGetScanFindings.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useScan("scan-123"));
    expect(result.current.isLoading).toBe(true);
    expect(result.current.scan).toBeNull();
    expect(result.current.findings).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it("fetches scan and findings", async () => {
    const scanData = {
      id: "scan-123",
      repoUrl: "https://github.com/test/repo",
      status: "completed",
      findingsCount: 1,
      createdAt: "2026-02-09T00:00:00Z",
    };
    const findingsData = [
      {
        id: "f1",
        scanId: "scan-123",
        engine: "Semgrep",
        ruleId: "sql-injection",
        severity: "critical",
        filePath: "src/db.ts",
        lineNumber: 42,
        title: "SQL Injection",
        description: "SQL injection vulnerability",
        owaspCategory: "A03:2021",
        fixAvailable: true,
        estimatedLoc: 8,
      },
    ];
    mockGetScan.mockResolvedValue(scanData);
    mockGetScanFindings.mockResolvedValue(findingsData);

    const { result } = renderHook(() => useScan("scan-123"));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.scan).toEqual(scanData);
    expect(result.current.findings).toHaveLength(1);
    expect(result.current.findings[0].title).toBe("SQL Injection");
    expect(result.current.findings[0].file).toBe("src/db.ts");
    expect(result.current.findings[0].line).toBe(42);
    expect(result.current.error).toBeNull();
  });

  it("maps FindingResponse to Finding shape", async () => {
    mockGetScan.mockResolvedValue({ id: "s1" });
    mockGetScanFindings.mockResolvedValue([
      {
        id: "f1",
        scanId: "s1",
        engine: "Trivy",
        ruleId: "xss",
        severity: "high",
        filePath: "src/views.ts",
        lineNumber: 10,
        title: "XSS",
        description: "Cross-site scripting",
        owaspCategory: null,
        fixAvailable: false,
        estimatedLoc: 3,
      },
    ]);

    const { result } = renderHook(() => useScan("s1"));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const finding = result.current.findings[0];
    expect(finding.file).toBe("src/views.ts");
    expect(finding.line).toBe(10);
    expect(finding.owasp).toBe("");
  });

  it("handles error and clears data", async () => {
    mockGetScan.mockRejectedValue(new Error("Network error"));
    mockGetScanFindings.mockRejectedValue(new Error("Network error"));

    const { result } = renderHook(() => useScan("scan-123"));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe("Failed to fetch scan data");
    expect(result.current.scan).toBeNull();
    expect(result.current.findings).toEqual([]);
  });

  it("provides a refetch function", async () => {
    mockGetScan.mockResolvedValue({ id: "s1" });
    mockGetScanFindings.mockResolvedValue([]);

    const { result } = renderHook(() => useScan("s1"));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(mockGetScan).toHaveBeenCalledTimes(1);
    result.current.refetch();
    await waitFor(() => expect(mockGetScan).toHaveBeenCalledTimes(2));
  });
});
