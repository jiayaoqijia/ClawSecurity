import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { ConnectWallet } from "./connect-wallet";

const mockConnect = vi.fn();
const mockDisconnect = vi.fn();
const mockUseAccount = vi.fn();
const mockUseConnect = vi.fn();
const mockUseDisconnect = vi.fn();

vi.mock("wagmi", () => ({
  useAccount: (...args: unknown[]) => mockUseAccount(...args),
  useConnect: (...args: unknown[]) => mockUseConnect(...args),
  useDisconnect: (...args: unknown[]) => mockUseDisconnect(...args),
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
    <button onClick={onClick} disabled={disabled ?? false}>
      {children}
    </button>
  ),
}));

vi.mock("lucide-react", () => ({
  Wallet: () => <span data-testid="icon-wallet" />,
}));

describe("ConnectWallet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
    mockUseDisconnect.mockReturnValue({ disconnect: mockDisconnect });
  });

  it("renders connector buttons when disconnected", () => {
    mockUseAccount.mockReturnValue({ address: undefined, isConnected: false });
    mockUseConnect.mockReturnValue({
      connect: mockConnect,
      connectors: [
        { uid: "c1", name: "MetaMask" },
        { uid: "c2", name: "WalletConnect" },
      ],
      isPending: false,
    });

    render(<ConnectWallet />);
    expect(screen.getAllByText("MetaMask").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("WalletConnect").length).toBeGreaterThanOrEqual(1);
  });

  it("calls connect with the right connector on click", () => {
    const connectors = [{ uid: "c1", name: "MetaMask" }];
    mockUseAccount.mockReturnValue({ address: undefined, isConnected: false });
    mockUseConnect.mockReturnValue({
      connect: mockConnect,
      connectors,
      isPending: false,
    });

    render(<ConnectWallet />);
    const btn = screen.getAllByText("MetaMask")[0].closest("button")!;
    fireEvent.click(btn);

    expect(mockConnect).toHaveBeenCalledWith({ connector: connectors[0] });
  });

  it("disables buttons when connection is pending", () => {
    mockUseAccount.mockReturnValue({ address: undefined, isConnected: false });
    mockUseConnect.mockReturnValue({
      connect: mockConnect,
      connectors: [{ uid: "c1", name: "MetaMask" }],
      isPending: true,
    });

    render(<ConnectWallet />);
    const btns = screen.getAllByRole("button");
    // Find the MetaMask button
    const metaMaskBtn = btns.find((b) => b.textContent?.includes("MetaMask"));
    expect(metaMaskBtn).toBeDefined();
    expect((metaMaskBtn as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows truncated address when connected", () => {
    mockUseAccount.mockReturnValue({
      address: "0x1234567890abcdef1234567890abcdef12345678",
      isConnected: true,
    });
    mockUseConnect.mockReturnValue({
      connect: mockConnect,
      connectors: [],
      isPending: false,
    });

    render(<ConnectWallet />);
    expect(screen.getAllByText("0x1234...5678").length).toBeGreaterThanOrEqual(1);
  });

  it("renders disconnect button when connected", () => {
    mockUseAccount.mockReturnValue({
      address: "0x1234567890abcdef1234567890abcdef12345678",
      isConnected: true,
    });
    mockUseConnect.mockReturnValue({
      connect: mockConnect,
      connectors: [],
      isPending: false,
    });

    render(<ConnectWallet />);
    const disconnectBtn = screen.getAllByText("Disconnect")[0].closest("button")!;
    fireEvent.click(disconnectBtn);
    expect(mockDisconnect).toHaveBeenCalled();
  });
});
