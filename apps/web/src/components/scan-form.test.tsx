import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { ScanForm } from "./scan-form";

const mockPush = vi.fn();
const mockSubmitScan = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/lib/api", () => ({
  submitScan: (...args: unknown[]) => mockSubmitScan(...args),
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  },
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    disabled,
    type,
  }: {
    children: React.ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    type?: string;
  }) => (
    <button disabled={disabled} type={type as "submit" | "button" | "reset"}>
      {children}
    </button>
  ),
}));

vi.mock("@/components/ui/input", () => ({
  Input: (props: Record<string, unknown>) => {
    const { className: _c, ...rest } = props;
    return <input {...rest} />;
  },
}));

vi.mock("lucide-react", () => ({
  Search: () => <span data-testid="icon-search" />,
  Loader2: () => <span data-testid="icon-loader" />,
}));

describe("ScanForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
  });

  it("renders form with URL input and submit button", () => {
    render(<ScanForm />);
    expect(screen.getByPlaceholderText("https://github.com/owner/repo")).toBeDefined();
    expect(screen.getAllByText("Scan").length).toBeGreaterThanOrEqual(1);
  });

  it("disables submit button when URL is empty", () => {
    render(<ScanForm />);
    const btns = screen.getAllByRole("button");
    const submitBtn = btns.find((b) => b.getAttribute("type") === "submit");
    expect(submitBtn).toBeDefined();
    expect((submitBtn as HTMLButtonElement).disabled).toBe(true);
  });

  it("enables submit button when URL is entered", async () => {
    render(<ScanForm />);
    const input = screen.getByPlaceholderText("https://github.com/owner/repo") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "https://github.com/test/repo" } });
    await waitFor(() => {
      const btns = screen.getAllByRole("button");
      const submitBtn = btns.find((b) => b.getAttribute("type") === "submit");
      expect((submitBtn as HTMLButtonElement).disabled).toBe(false);
    });
  });

  it("submits scan and navigates to results", async () => {
    mockSubmitScan.mockResolvedValue({ id: "scan-abc" });
    render(<ScanForm />);

    const input = screen.getByPlaceholderText("https://github.com/owner/repo");
    fireEvent.change(input, { target: { value: "https://github.com/test/repo" } });

    const form = input.closest("form")!;
    fireEvent.submit(form);

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/scan/scan-abc"));
    expect(mockSubmitScan).toHaveBeenCalledWith("https://github.com/test/repo");
  });

  it("shows scanning state during submission", async () => {
    mockSubmitScan.mockReturnValue(new Promise(() => {}));
    render(<ScanForm />);

    const input = screen.getByPlaceholderText("https://github.com/owner/repo");
    fireEvent.change(input, { target: { value: "https://github.com/test/repo" } });

    const form = input.closest("form")!;
    fireEvent.submit(form);

    await waitFor(() =>
      expect(screen.getAllByText("Scanning...").length).toBeGreaterThanOrEqual(1),
    );
  });

  it("displays error message on failure", async () => {
    mockSubmitScan.mockRejectedValue(new Error("Network error"));
    render(<ScanForm />);

    const input = screen.getByPlaceholderText("https://github.com/owner/repo");
    fireEvent.change(input, { target: { value: "https://github.com/test/repo" } });

    const form = input.closest("form")!;
    fireEvent.submit(form);

    await waitFor(() =>
      expect(
        screen.getAllByText("Failed to submit scan. Is the API running?").length,
      ).toBeGreaterThanOrEqual(1),
    );
  });
});
