import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Command } from "commander";

const mockFetch = vi.fn();
globalThis.fetch = mockFetch;

const { registerScheduleCommand } = await import("./schedule.js");

describe("schedule command", () => {
  let program: Command;
  let logSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    program = new Command();
    program.exitOverride();
    registerScheduleCommand(program);
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    process.exitCode = undefined;
  });

  afterEach(() => {
    logSpy.mockRestore();
    errorSpy.mockRestore();
    process.exitCode = undefined;
  });

  it("lists schedules in table format", async () => {
    const schedules = [
      {
        id: "sched-1",
        repoUrl: "https://github.com/org/repo",
        cron: "0 0 * * *",
        enabled: true,
        nextRun: "2026-02-10T00:00:00Z",
      },
    ];

    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(schedules),
    });

    await program.parseAsync(["node", "clawsec", "schedule", "list"]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("ID");
    expect(output).toContain("REPO");
    expect(output).toContain("CRON");
    expect(output).toContain("ENABLED");
    expect(output).toContain("NEXT RUN");
    expect(output).toContain("sched-1");
    expect(output).toContain("https://github.com/org/repo");
  });

  it("lists schedules as JSON with --json flag", async () => {
    const schedules = [
      {
        id: "sched-1",
        repoUrl: "https://github.com/org/repo",
        cron: "0 0 * * *",
        enabled: true,
        nextRun: "2026-02-10T00:00:00Z",
      },
    ];

    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(schedules),
    });

    await program.parseAsync(["node", "clawsec", "schedule", "list", "--json"]);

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
    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe("sched-1");
  });

  it("shows 'No schedules found.' when list is empty", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    });

    await program.parseAsync(["node", "clawsec", "schedule", "list"]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("No schedules found.");
  });

  it("creates a schedule", async () => {
    const created = {
      id: "sched-new",
      repoUrl: "https://github.com/org/repo",
      cron: "0 6 * * 1",
      enabled: true,
      nextRun: "2026-02-17T06:00:00Z",
    };

    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(created),
    });

    await program.parseAsync([
      "node", "clawsec", "schedule", "create",
      "--repo", "https://github.com/org/repo",
      "--cron", "0 6 * * 1",
    ]);

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/schedules"),
      expect.objectContaining({ method: "POST" }),
    );

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Schedule created: sched-new");
  });

  it("creates a schedule with --engines option", async () => {
    const created = {
      id: "sched-new",
      repoUrl: "https://github.com/org/repo",
      cron: "0 6 * * 1",
      enabled: true,
      nextRun: "2026-02-17T06:00:00Z",
      engines: ["semgrep", "trivy"],
    };

    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(created),
    });

    await program.parseAsync([
      "node", "clawsec", "schedule", "create",
      "--repo", "https://github.com/org/repo",
      "--cron", "0 6 * * 1",
      "--engines", "semgrep,trivy",
    ]);

    const callBody = JSON.parse(String(mockFetch.mock.calls[0][1].body));
    expect(callBody.engines).toEqual(["semgrep", "trivy"]);
  });

  it("deletes a schedule", async () => {
    mockFetch.mockResolvedValue({ ok: true });

    await program.parseAsync(["node", "clawsec", "schedule", "delete", "sched-1"]);

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/schedules/sched-1"),
      expect.objectContaining({ method: "DELETE" }),
    );

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Schedule sched-1 deleted.");
  });

  it("toggles a schedule", async () => {
    const current = {
      id: "sched-1",
      repoUrl: "https://github.com/org/repo",
      cron: "0 0 * * *",
      enabled: true,
      nextRun: "2026-02-10T00:00:00Z",
    };
    const updated = { ...current, enabled: false };

    mockFetch
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(current) })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(updated) });

    await program.parseAsync(["node", "clawsec", "schedule", "toggle", "sched-1"]);

    // Second call should be PUT with enabled: false
    const putCall = mockFetch.mock.calls[1];
    const putBody = JSON.parse(String(putCall[1].body));
    expect(putBody.enabled).toBe(false);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Schedule sched-1 disabled.");
  });

  it("handles API errors on list", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
    });

    await program.parseAsync(["node", "clawsec", "schedule", "list"]);

    const output = errorSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Error: 500");
    expect(process.exitCode).toBe(1);
  });

  it("handles API errors on create", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 422,
      statusText: "Unprocessable Entity",
    });

    await program.parseAsync([
      "node", "clawsec", "schedule", "create",
      "--repo", "https://github.com/org/repo",
      "--cron", "bad",
    ]);

    const output = errorSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Error: 422");
    expect(process.exitCode).toBe(1);
  });

  it("uses custom --api-url", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    });

    await program.parseAsync([
      "node", "clawsec", "schedule", "list",
      "--api-url", "https://api.example.com",
    ]);

    expect(mockFetch).toHaveBeenCalledWith(
      "https://api.example.com/api/v1/schedules",
      expect.any(Object),
    );
  });
});
