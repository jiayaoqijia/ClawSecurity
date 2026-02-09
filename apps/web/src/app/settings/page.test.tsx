import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import SettingsPage from "./page";

const mockUseNotificationSettings = vi.fn();

vi.mock("@/lib/hooks/use-notification-settings", () => ({
  useNotificationSettings: (...args: unknown[]) =>
    mockUseNotificationSettings(...args),
}));

vi.mock("@/lib/utils", () => ({
  cn: (...inputs: string[]) => inputs.filter(Boolean).join(" "),
}));

vi.mock("@/components/ui/card", () => ({
  Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardContent: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CardHeader: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  CardTitle: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <h2 className={className}>{children}</h2>,
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    ...props
  }: {
    children: React.ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    className?: string;
  }) => <button {...props}>{children}</button>,
}));

vi.mock("@/components/ui/input", () => ({
  Input: (props: Record<string, unknown>) => <input {...props} />,
}));

vi.mock("@/components/ui/skeleton", () => ({
  Skeleton: ({ className }: { className?: string }) => (
    <div data-testid="skeleton" className={className} />
  ),
}));

vi.mock("@/components/ui/separator", () => ({
  Separator: () => <hr />,
}));

describe("SettingsPage", () => {
  it("renders settings heading", () => {
    mockUseNotificationSettings.mockReturnValue({
      settings: {
        emailOnScanComplete: true,
        emailOnHighSeverity: true,
        slackWebhookUrl: null,
      },
      updateSettings: vi.fn(),
      loading: false,
      error: null,
    });
    render(<SettingsPage />);
    expect(screen.getAllByText("Settings").length).toBeGreaterThanOrEqual(1);
  });

  it("renders toggle switches when settings are loaded", () => {
    mockUseNotificationSettings.mockReturnValue({
      settings: {
        emailOnScanComplete: true,
        emailOnHighSeverity: false,
        slackWebhookUrl: null,
      },
      updateSettings: vi.fn(),
      loading: false,
      error: null,
    });
    render(<SettingsPage />);
    const toggles = screen.getAllByRole("switch");
    expect(toggles.length).toBeGreaterThanOrEqual(2);
  });

  it("shows loading skeleton while loading", () => {
    mockUseNotificationSettings.mockReturnValue({
      settings: null,
      updateSettings: vi.fn(),
      loading: true,
      error: null,
    });
    render(<SettingsPage />);
    const skeletons = screen.getAllByTestId("skeleton");
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("shows error state when API is unavailable", () => {
    mockUseNotificationSettings.mockReturnValue({
      settings: {
        emailOnScanComplete: true,
        emailOnHighSeverity: true,
        slackWebhookUrl: null,
      },
      updateSettings: vi.fn(),
      loading: false,
      error: "API error",
    });
    render(<SettingsPage />);
    expect(
      screen.getAllByText("Using default settings. API unavailable.").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders save button", () => {
    mockUseNotificationSettings.mockReturnValue({
      settings: {
        emailOnScanComplete: true,
        emailOnHighSeverity: true,
        slackWebhookUrl: null,
      },
      updateSettings: vi.fn(),
      loading: false,
      error: null,
    });
    render(<SettingsPage />);
    expect(
      screen.getAllByText("Save Settings").length,
    ).toBeGreaterThanOrEqual(1);
  });
});
