import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { DemoScanForm } from "./demo-scan-form";

const mockSubmitDemoScan = vi.fn();

vi.mock("@/lib/api", () => ({
  submitDemoScan: (...args: unknown[]) => mockSubmitDemoScan(...args),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

vi.mock("@/lib/utils", () => ({
  cn: (...inputs: string[]) => inputs.filter(Boolean).join(" "),
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    disabled,
    type,
    asChild,
  }: {
    children: React.ReactNode;
    disabled?: boolean;
    type?: string;
    asChild?: boolean;
    size?: string;
  }) =>
    asChild ? (
      <>{children}</>
    ) : (
      <button disabled={disabled} type={type as "submit" | "button" | "reset"}>
        {children}
      </button>
    ),
}));

vi.mock("lucide-react", () => ({
  Loader2: () => <span data-testid="icon-loader" />,
  CheckCircle2: () => <span data-testid="icon-check" />,
  AlertCircle: () => <span data-testid="icon-alert" />,
}));

describe("DemoScanForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
  });

  it("renders the form with input and submit button", () => {
    render(<DemoScanForm />);
    expect(
      screen.getByPlaceholderText("https://github.com/owner/repo"),
    ).toBeDefined();
    expect(
      screen.getAllByText("Try It Free").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("disables submit button when input is empty", () => {
    render(<DemoScanForm />);
    const btns = screen.getAllByRole("button");
    const submitBtn = btns.find((b) => b.getAttribute("type") === "submit");
    expect(submitBtn).toBeDefined();
    expect((submitBtn as HTMLButtonElement).disabled).toBe(true);
  });

  it("enables submit button when input has value", () => {
    render(<DemoScanForm />);
    const input = screen.getByPlaceholderText("https://github.com/owner/repo");
    fireEvent.change(input, {
      target: { value: "https://github.com/test/repo" },
    });
    const btns = screen.getAllByRole("button");
    const submitBtn = btns.find((b) => b.getAttribute("type") === "submit");
    expect((submitBtn as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows loading state during scan submission", async () => {
    mockSubmitDemoScan.mockReturnValue(new Promise(() => {}));
    render(<DemoScanForm />);
    const input = screen.getByPlaceholderText("https://github.com/owner/repo");
    fireEvent.change(input, {
      target: { value: "https://github.com/test/repo" },
    });
    const form = input.closest("form")!;
    fireEvent.submit(form);
    await waitFor(() => {
      expect(
        screen.getAllByText(/Scanning/).length,
      ).toBeGreaterThanOrEqual(1);
    });
  });

  it("shows success state after scan is queued", async () => {
    mockSubmitDemoScan.mockResolvedValue({
      scanId: "scan-123",
      status: "queued",
      message: "Demo scan queued",
    });
    render(<DemoScanForm />);
    const input = screen.getByPlaceholderText("https://github.com/owner/repo");
    fireEvent.change(input, {
      target: { value: "https://github.com/test/repo" },
    });
    const form = input.closest("form")!;
    fireEvent.submit(form);
    await waitFor(() => {
      expect(
        screen.getAllByText("Scan queued successfully!").length,
      ).toBeGreaterThanOrEqual(1);
    });
  });

  it("renders link to scan results on success", async () => {
    mockSubmitDemoScan.mockResolvedValue({
      scanId: "scan-456",
      status: "queued",
      message: "Demo scan queued",
    });
    render(<DemoScanForm />);
    const input = screen.getByPlaceholderText("https://github.com/owner/repo");
    fireEvent.change(input, {
      target: { value: "https://github.com/test/repo" },
    });
    const form = input.closest("form")!;
    fireEvent.submit(form);
    await waitFor(() => {
      const link = screen.getAllByText("View Results")[0].closest("a");
      expect(link?.getAttribute("href")).toBe("/scan/scan-456");
    });
  });

  it("shows error message on failure", async () => {
    mockSubmitDemoScan.mockRejectedValue(new Error("Rate limit exceeded"));
    render(<DemoScanForm />);
    const input = screen.getByPlaceholderText("https://github.com/owner/repo");
    fireEvent.change(input, {
      target: { value: "https://github.com/test/repo" },
    });
    const form = input.closest("form")!;
    fireEvent.submit(form);
    await waitFor(() => {
      expect(
        screen.getAllByText("Rate limit exceeded").length,
      ).toBeGreaterThanOrEqual(1);
    });
  });

  it("calls submitDemoScan with trimmed repo URL", async () => {
    mockSubmitDemoScan.mockResolvedValue({
      scanId: "scan-789",
      status: "queued",
      message: "Demo scan queued",
    });
    render(<DemoScanForm />);
    const input = screen.getByPlaceholderText("https://github.com/owner/repo");
    fireEvent.change(input, {
      target: { value: "  https://github.com/test/repo  " },
    });
    const form = input.closest("form")!;
    fireEvent.submit(form);
    await waitFor(() => {
      expect(mockSubmitDemoScan).toHaveBeenCalledWith(
        "https://github.com/test/repo",
      );
    });
  });
});
