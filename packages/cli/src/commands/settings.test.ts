import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Command } from "commander";

const mockFetch = vi.fn();
globalThis.fetch = mockFetch;

const { registerSettingsCommand } = await import("./settings.js");

describe("settings command", () => {
  let program: Command;
  let logSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    program = new Command();
    program.exitOverride();
    registerSettingsCommand(program);
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    process.exitCode = undefined;
  });

  afterEach(() => {
    logSpy.mockRestore();
    errorSpy.mockRestore();
    process.exitCode = undefined;
  });

  it("shows notification settings", async () => {
    const settings = {
      emailScanComplete: true,
      emailHighSeverity: false,
      slackWebhook: "https://hooks.slack.com/test",
    };

    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(settings),
    });

    await program.parseAsync(["node", "clawsec", "settings", "show"]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Notification Settings:");
    expect(output).toContain("Email on scan complete: Yes");
    expect(output).toContain("Email on high severity: No");
    expect(output).toContain("https://hooks.slack.com/test");
  });

  it("shows settings as JSON with --json flag", async () => {
    const settings = {
      emailScanComplete: true,
      emailHighSeverity: true,
      slackWebhook: null,
    };

    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(settings),
    });

    await program.parseAsync(["node", "clawsec", "settings", "show", "--json"]);

    const jsonCall = logSpy.mock.calls.find((c: unknown[]) => {
      try {
        JSON.parse(String(c[0]));
        return true;
      } catch {
        return false;
      }
    });

    expect(jsonCall).toBeDefined();
    const parsed = JSON.parse(String(jsonCall![0]));
    expect(parsed.emailScanComplete).toBe(true);
    expect(parsed.slackWebhook).toBeNull();
  });

  it("updates settings", async () => {
    const updated = {
      emailScanComplete: false,
      emailHighSeverity: true,
      slackWebhook: "https://hooks.slack.com/new",
    };

    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(updated),
    });

    await program.parseAsync([
      "node", "clawsec", "settings", "update",
      "--email-scan-complete", "false",
      "--email-high-severity", "true",
      "--slack-webhook", "https://hooks.slack.com/new",
    ]);

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/notifications/settings"),
      expect.objectContaining({ method: "PUT" }),
    );

    const callBody = JSON.parse(String(mockFetch.mock.calls[0]![1].body));
    expect(callBody.emailScanComplete).toBe(false);
    expect(callBody.emailHighSeverity).toBe(true);
    expect(callBody.slackWebhook).toBe("https://hooks.slack.com/new");

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Settings updated.");
  });

  it("shows 'Not configured' for null slack webhook", async () => {
    const settings = {
      emailScanComplete: false,
      emailHighSeverity: false,
      slackWebhook: null,
    };

    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(settings),
    });

    await program.parseAsync(["node", "clawsec", "settings", "show"]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Not configured");
  });

  it("handles API errors on show", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
    });

    await program.parseAsync(["node", "clawsec", "settings", "show"]);

    const output = errorSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Error: 500");
    expect(process.exitCode).toBe(1);
  });

  it("handles API errors on update", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 400,
      statusText: "Bad Request",
    });

    await program.parseAsync([
      "node", "clawsec", "settings", "update",
      "--email-scan-complete", "true",
    ]);

    const output = errorSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Error: 400");
    expect(process.exitCode).toBe(1);
  });
});
