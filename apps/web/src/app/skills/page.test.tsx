import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import SkillsPage from "./page";

const mockGetSkillScans = vi.fn();

vi.mock("@/lib/api", () => ({
  getSkillScans: (...args: unknown[]) => mockGetSkillScans(...args),
}));

vi.mock("@/lib/utils", () => ({
  cn: (...inputs: string[]) => inputs.filter(Boolean).join(" "),
}));

vi.mock("@/components/ui/card", () => ({
  Card: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => (
    <div data-testid="card" className={className}>
      {children}
    </div>
  ),
  CardContent: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <div className={className}>{children}</div>,
}));

vi.mock("@/components/ui/badge", () => ({
  Badge: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
    variant?: string;
  }) => (
    <span data-testid="badge" className={className}>
      {children}
    </span>
  ),
}));

vi.mock("@/components/ui/skeleton", () => ({
  Skeleton: ({ className }: { className?: string }) => (
    <div data-testid="skeleton" className={className} />
  ),
}));

vi.mock("@/components/ui/table", () => ({
  Table: ({ children }: { children: React.ReactNode }) => (
    <table data-testid="table">{children}</table>
  ),
  TableHeader: ({ children }: { children: React.ReactNode }) => (
    <thead>{children}</thead>
  ),
  TableBody: ({ children }: { children: React.ReactNode }) => (
    <tbody>{children}</tbody>
  ),
  TableRow: ({
    children,
    onClick,
    className,
  }: {
    children: React.ReactNode;
    onClick?: () => void;
    className?: string;
  }) => (
    <tr onClick={onClick} className={className}>
      {children}
    </tr>
  ),
  TableHead: ({
    children,
    className,
  }: {
    children?: React.ReactNode;
    className?: string;
  }) => <th className={className}>{children}</th>,
  TableCell: ({
    children,
    className,
    colSpan,
  }: {
    children?: React.ReactNode;
    className?: string;
    colSpan?: number;
  }) => (
    <td className={className} colSpan={colSpan}>
      {children}
    </td>
  ),
}));

vi.mock("lucide-react", () => ({
  ShieldCheck: ({ className }: { className?: string }) => (
    <span data-testid="icon-shield-check" className={className} />
  ),
  ShieldAlert: ({ className }: { className?: string }) => (
    <span data-testid="icon-shield-alert" className={className} />
  ),
  ShieldX: ({ className }: { className?: string }) => (
    <span data-testid="icon-shield-x" className={className} />
  ),
  ShieldQuestion: ({ className }: { className?: string }) => (
    <span data-testid="icon-shield-question" className={className} />
  ),
  ChevronDown: () => <span data-testid="icon-chevron-down" />,
  ChevronRight: () => <span data-testid="icon-chevron-right" />,
  CheckCircle2: ({ className }: { className?: string }) => (
    <span data-testid="icon-check-circle" className={className} />
  ),
  AlertTriangle: ({ className }: { className?: string }) => (
    <span data-testid="icon-alert-triangle" className={className} />
  ),
  XCircle: ({ className }: { className?: string }) => (
    <span data-testid="icon-x-circle" className={className} />
  ),
}));

const mockSkillScans = [
  {
    skillName: "code-runner",
    skillPath: "/opt/skills/code-runner",
    trustLevel: "trusted",
    integrityStatus: "verified",
    findings: [],
    checksums: [
      {
        filePath: "index.ts",
        sha256: "abc123def456abc123def456abc123def456abc123def456abc123def456abcd",
        verifiedAt: "2025-06-01T12:00:00Z",
        status: "match",
      },
    ],
    scannedAt: "2025-06-01T12:00:00Z",
  },
  {
    skillName: "data-fetcher",
    skillPath: "/opt/skills/data-fetcher",
    trustLevel: "unknown",
    integrityStatus: "drift_detected",
    findings: [
      {
        id: "f-1",
        severity: "critical",
        pattern: "eval(",
        description: "Dangerous eval() call detected",
        file: "handler.ts",
        line: 42,
        evidence: "eval(userInput)",
        category: "code_execution",
      },
      {
        id: "f-2",
        severity: "high",
        pattern: "process.env.*fetch",
        description: "Potential data exfiltration via env vars",
        file: "utils.ts",
        line: 15,
        category: "data_exfiltration",
      },
    ],
    checksums: [
      {
        filePath: "handler.ts",
        sha256: "xyz789xyz789xyz789xyz789xyz789xyz789xyz789xyz789xyz789xyz789xyzd",
        verifiedAt: "2025-06-01T12:00:00Z",
        status: "mismatch",
      },
    ],
    scannedAt: "2025-06-02T10:00:00Z",
  },
  {
    skillName: "blocked-skill",
    skillPath: "/opt/skills/blocked-skill",
    trustLevel: "blocked",
    integrityStatus: "failed",
    findings: [],
    checksums: [],
    scannedAt: "2025-06-03T08:00:00Z",
  },
];

describe("SkillsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSkillScans.mockResolvedValue(mockSkillScans);
  });

  it("renders the page title", async () => {
    await act(async () => {
      render(<SkillsPage />);
    });
    expect(screen.getAllByText("Skill Security").length).toBeGreaterThanOrEqual(1);
  });

  it("displays skill names in the table", async () => {
    await act(async () => {
      render(<SkillsPage />);
    });
    expect(screen.getAllByText("code-runner").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("data-fetcher").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("blocked-skill").length).toBeGreaterThanOrEqual(1);
  });

  it("shows trust level badges", async () => {
    await act(async () => {
      render(<SkillsPage />);
    });
    const badges = screen.getAllByTestId("badge");
    const texts = badges.map((b) => b.textContent);
    expect(texts).toContain("trusted");
    expect(texts).toContain("unknown");
    expect(texts).toContain("blocked");
  });

  it("shows findings count", async () => {
    await act(async () => {
      render(<SkillsPage />);
    });
    const badges = screen.getAllByTestId("badge");
    const texts = badges.map((b) => b.textContent);
    expect(texts).toContain("2");
  });

  it("shows integrity status indicators", async () => {
    await act(async () => {
      render(<SkillsPage />);
    });
    expect(screen.getAllByText("Verified").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Drift Detected").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Failed").length).toBeGreaterThanOrEqual(1);
  });

  it("shows no scans message when list is empty", async () => {
    mockGetSkillScans.mockResolvedValue([]);
    await act(async () => {
      render(<SkillsPage />);
    });
    expect(screen.getAllByText("No skill scans found").length).toBeGreaterThanOrEqual(1);
  });

  it("expands skill details on click and shows finding details", async () => {
    await act(async () => {
      render(<SkillsPage />);
    });
    // Find the skill name in the table row (font-medium span)
    const skillNameEls = screen.getAllByText("data-fetcher");
    const row = skillNameEls[0].closest("tr");
    await act(async () => {
      fireEvent.click(row!);
    });
    expect(screen.getAllByText("/opt/skills/data-fetcher").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Dangerous eval() call detected").length).toBeGreaterThanOrEqual(1);
    // Verify finding file, line, and evidence details
    expect(screen.getAllByText(/handler\.ts/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/line 42/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/eval\(userInput\)/).length).toBeGreaterThanOrEqual(1);
  });

  it("shows file checksums in expanded view", async () => {
    await act(async () => {
      render(<SkillsPage />);
    });
    const skillNameEls = screen.getAllByText("code-runner");
    const row = skillNameEls[0].closest("tr");
    await act(async () => {
      fireEvent.click(row!);
    });
    expect(screen.getAllByText("index.ts").length).toBeGreaterThanOrEqual(1);
  });

  it("handles fetch failure gracefully", async () => {
    mockGetSkillScans.mockRejectedValue(new Error("network error"));
    await act(async () => {
      render(<SkillsPage />);
    });
    expect(screen.getAllByText("No skill scans found").length).toBeGreaterThanOrEqual(1);
  });

  it("collapses expanded detail on second click", async () => {
    await act(async () => {
      render(<SkillsPage />);
    });
    const skillNameEls = screen.getAllByText("data-fetcher");
    const row = skillNameEls[0].closest("tr");
    await act(async () => {
      fireEvent.click(row!);
    });
    expect(screen.getAllByText("Dangerous eval() call detected").length).toBeGreaterThanOrEqual(1);
    await act(async () => {
      fireEvent.click(row!);
    });
    expect(screen.queryAllByText("Dangerous eval() call detected").length).toBe(0);
  });

  it("calls getSkillScans on mount", async () => {
    await act(async () => {
      render(<SkillsPage />);
    });
    expect(mockGetSkillScans).toHaveBeenCalledOnce();
  });
});
