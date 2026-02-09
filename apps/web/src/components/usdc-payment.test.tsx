import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { UsdcPayment } from "./usdc-payment";

const mockUseAccount = vi.fn();
const mockUseReadContract = vi.fn();
const mockWriteContract = vi.fn();
const mockUseWriteContract = vi.fn();
const mockUseWaitForTransactionReceipt = vi.fn();

vi.mock("wagmi", () => ({
  useAccount: (...args: unknown[]) => mockUseAccount(...args),
  useReadContract: (...args: unknown[]) => mockUseReadContract(...args),
  useWriteContract: (...args: unknown[]) => mockUseWriteContract(...args),
  useWaitForTransactionReceipt: (...args: unknown[]) =>
    mockUseWaitForTransactionReceipt(...args),
}));

vi.mock("viem", () => ({
  parseUnits: (value: string, decimals: number) =>
    BigInt(Math.round(Number(value) * 10 ** decimals)),
  pad: (hex: string) => hex,
  toHex: (bytes: Uint8Array) =>
    "0x" + Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join(""),
}));

vi.mock("@/lib/contracts", () => ({
  USDC_ADDRESS: "0xUSDC",
  ESCROW_ADDRESS: "0xESCROW",
  USDC_DECIMALS: 6,
  erc20Abi: [],
  escrowAbi: [],
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    onClick,
    disabled,
  }: {
    children: React.ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    variant?: string;
    size?: string;
  }) => (
    <button onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
}));

vi.mock("@/components/connect-wallet", () => ({
  ConnectWallet: () => <div data-testid="connect-wallet">ConnectWallet</div>,
}));

vi.mock("lucide-react", () => ({
  Loader2: () => <span data-testid="icon-loader" />,
  CheckCircle2: () => <span data-testid="icon-check" />,
  AlertCircle: () => <span data-testid="icon-alert" />,
}));

describe("UsdcPayment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseWriteContract.mockReturnValue({
      writeContract: mockWriteContract,
      data: undefined,
      isPending: false,
    });
    mockUseWaitForTransactionReceipt.mockReturnValue({
      isLoading: false,
      isSuccess: false,
    });
  });

  it("shows connect wallet prompt when disconnected", () => {
    mockUseAccount.mockReturnValue({ address: undefined, isConnected: false });
    mockUseReadContract.mockReturnValue({ data: undefined });

    render(<UsdcPayment fixId="fix-1" amount={1.5} />);
    expect(
      screen.getAllByText("Connect your wallet to pay with USDC on Base.").length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId("connect-wallet").length).toBeGreaterThanOrEqual(1);
  });

  it("shows approve button when connected with no allowance", () => {
    mockUseAccount.mockReturnValue({
      address: "0x1234567890abcdef1234567890abcdef12345678",
      isConnected: true,
    });
    mockUseReadContract.mockImplementation(({ functionName }: { functionName: string }) => {
      if (functionName === "allowance") return { data: 0n };
      if (functionName === "balanceOf") return { data: 2_000_000n };
      return { data: undefined };
    });

    render(<UsdcPayment fixId="fix-1" amount={1.5} />);
    expect(screen.getAllByText("1. Approve USDC").length).toBeGreaterThanOrEqual(1);
  });

  it("shows insufficient balance message", () => {
    mockUseAccount.mockReturnValue({
      address: "0x1234567890abcdef1234567890abcdef12345678",
      isConnected: true,
    });
    mockUseReadContract.mockImplementation(({ functionName }: { functionName: string }) => {
      if (functionName === "allowance") return { data: 0n };
      if (functionName === "balanceOf") return { data: 100n };
      return { data: undefined };
    });

    render(<UsdcPayment fixId="fix-1" amount={1.5} />);
    const msgs = screen.getAllByText(/Insufficient USDC balance/);
    expect(msgs.length).toBeGreaterThanOrEqual(1);
  });

  it("shows pay button when allowance is sufficient", () => {
    mockUseAccount.mockReturnValue({
      address: "0x1234567890abcdef1234567890abcdef12345678",
      isConnected: true,
    });
    mockUseReadContract.mockImplementation(({ functionName }: { functionName: string }) => {
      if (functionName === "allowance") return { data: 10_000_000n };
      if (functionName === "balanceOf") return { data: 10_000_000n };
      return { data: undefined };
    });

    render(<UsdcPayment fixId="fix-1" amount={1.5} />);
    expect(screen.getAllByText(/Pay/).length).toBeGreaterThanOrEqual(1);
  });
});
