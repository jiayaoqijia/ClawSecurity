import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import AdvisoriesPage from "./page";

const mockGetAdvisories = vi.fn();
const mockPollAdvisories = vi.fn();

vi.mock("@/lib/api", () => ({
  getAdvisories: (...args: unknown[]) => mockGetAdvisories(...args),
  pollAdvisories: (...args: unknown[]) => mockPollAdvisories(...args),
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

vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    disabled,
    onClick,
    ...props
  }: {
    children: React.ReactNode;
    disabled?: boolean;
    onClick?: () => void;
    className?: string;
    variant?: string;
    size?: string;
  }) => (
    <button disabled={disabled} onClick={onClick} {...props}>
      {children}
    </button>
  ),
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
  Shield: () => <span data-testid="icon-shield" />,
  RefreshCw: () => <span data-testid="icon-refresh" />,
  ChevronDown: () => <span data-testid="icon-chevron-down" />,
  ChevronRight: () => <span data-testid="icon-chevron-right" />,
  ChevronLeft: () => <span data-testid="icon-chevron-left" />,
  Loader2: ({ className }: { className?: string }) => (
    <span data-testid="icon-loader" className={className} />
  ),
  ExternalLink: () => <span data-testid="icon-external-link" />,
}));

const mockAdvisories = [
  {
    id: "adv-001",
    severity: "critical",
    type: "cve",
    title: "Remote Code Execution in skill-runner",
    description: "A vulnerability allows remote code execution via crafted input.",
    cvssScore: 9.8,
    nvdUrl: "https://nvd.nist.gov/vuln/detail/CVE-2025-0001",
    affectedSkills: ["skill-runner", "code-executor"],
    action: "Update to version 2.1.0 or later",
    source: "nvd",
    createdAt: "2025-06-01T12:00:00Z",
    updatedAt: "2025-06-01T12:00:00Z",
  },
  {
    id: "adv-002",
    severity: "high",
    type: "prompt_injection",
    title: "Prompt injection via user input",
    description: "Untrusted input passed directly to LLM prompt.",
    cvssScore: 7.5,
    nvdUrl: null,
    affectedSkills: ["chat-skill"],
    action: "Sanitize user input before injection",
    source: "clawsec",
    createdAt: "2025-06-02T10:00:00Z",
    updatedAt: "2025-06-02T10:00:00Z",
  },
  {
    id: "adv-003",
    severity: "medium",
    type: "vulnerable_skill",
    title: "Outdated dependency in data-fetcher",
    description: "Uses a known-vulnerable version of axios.",
    cvssScore: 5.3,
    nvdUrl: null,
    affectedSkills: [],
    action: "Upgrade axios to 1.6.0+",
    source: "community",
    createdAt: "2025-06-03T08:00:00Z",
    updatedAt: "2025-06-03T08:00:00Z",
  },
];

describe("AdvisoriesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAdvisories.mockResolvedValue(mockAdvisories);
    mockPollAdvisories.mockResolvedValue({ polled: 10, newAdvisories: 2 });
  });

  it("renders the page title", async () => {
    await act(async () => {
      render(<AdvisoriesPage />);
    });
    expect(screen.getByText("Security Advisories")).toBeDefined();
  });

  it("displays advisory titles in the table", async () => {
    await act(async () => {
      render(<AdvisoriesPage />);
    });
    expect(screen.getAllByText("Remote Code Execution in skill-runner").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Prompt injection via user input").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Outdated dependency in data-fetcher").length).toBeGreaterThanOrEqual(1);
  });

  it("shows severity badges for each advisory", async () => {
    await act(async () => {
      render(<AdvisoriesPage />);
    });
    const badges = screen.getAllByTestId("badge");
    const texts = badges.map((b) => b.textContent);
    expect(texts).toContain("critical");
    expect(texts).toContain("high");
    expect(texts).toContain("medium");
  });

  it("shows CVSS scores", async () => {
    await act(async () => {
      render(<AdvisoriesPage />);
    });
    expect(screen.getAllByText("9.8").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("7.5").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("5.3").length).toBeGreaterThanOrEqual(1);
  });

  it("shows type badges", async () => {
    await act(async () => {
      render(<AdvisoriesPage />);
    });
    const badges = screen.getAllByTestId("badge");
    const texts = badges.map((b) => b.textContent);
    expect(texts).toContain("CVE");
    expect(texts).toContain("Prompt Injection");
    expect(texts).toContain("Vulnerable Skill");
  });

  it("shows no advisories message when list is empty", async () => {
    mockGetAdvisories.mockResolvedValue([]);
    await act(async () => {
      render(<AdvisoriesPage />);
    });
    expect(screen.getAllByText("No advisories found").length).toBeGreaterThanOrEqual(1);
  });

  it("expands advisory details on click and shows affected skills", async () => {
    await act(async () => {
      render(<AdvisoriesPage />);
    });
    const titleEls = screen.getAllByText("Remote Code Execution in skill-runner");
    const row = titleEls[0].closest("tr");
    await act(async () => {
      fireEvent.click(row!);
    });
    expect(
      screen.getAllByText("A vulnerability allows remote code execution via crafted input.").length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("View on NVD").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("code-executor").length).toBeGreaterThanOrEqual(1);
  });

  it("handles poll button click", async () => {
    await act(async () => {
      render(<AdvisoriesPage />);
    });
    const buttons = screen.getAllByRole("button");
    const pollBtn = buttons.find((b) => b.textContent?.includes("Poll Now"));
    await act(async () => {
      fireEvent.click(pollBtn!);
    });
    expect(mockPollAdvisories).toHaveBeenCalled();
  });

  it("disables poll button while polling", async () => {
    let resolvePolling: () => void;
    mockPollAdvisories.mockReturnValue(
      new Promise<{ polled: number; newAdvisories: number }>((resolve) => {
        resolvePolling = () => resolve({ polled: 5, newAdvisories: 1 });
      }),
    );
    await act(async () => {
      render(<AdvisoriesPage />);
    });
    const buttons = screen.getAllByRole("button");
    const pollBtn = buttons.find((b) => b.textContent?.includes("Poll Now"))!;
    act(() => {
      fireEvent.click(pollBtn);
    });
    expect(pollBtn.disabled).toBe(true);
    await act(async () => {
      resolvePolling!();
    });
  });

  it("renders pagination controls", async () => {
    await act(async () => {
      render(<AdvisoriesPage />);
    });
    const buttons = screen.getAllByRole("button");
    const prevBtn = buttons.find((b) => b.textContent?.includes("Previous"));
    const nextBtn = buttons.find((b) => b.textContent?.includes("Next"));
    expect(prevBtn).toBeDefined();
    expect(nextBtn).toBeDefined();
  });

  it("disables previous button on first page", async () => {
    await act(async () => {
      render(<AdvisoriesPage />);
    });
    const buttons = screen.getAllByRole("button");
    const prevBtn = buttons.find((b) => b.textContent?.includes("Previous"))!;
    expect(prevBtn.disabled).toBe(true);
  });

  it("handles fetch failure gracefully", async () => {
    mockGetAdvisories.mockRejectedValue(new Error("network error"));
    await act(async () => {
      render(<AdvisoriesPage />);
    });
    expect(screen.getAllByText("No advisories found").length).toBeGreaterThanOrEqual(1);
  });

  it("calls getAdvisories with correct params", async () => {
    await act(async () => {
      render(<AdvisoriesPage />);
    });
    expect(mockGetAdvisories).toHaveBeenCalledWith({ limit: 10, offset: 0 });
  });
});
