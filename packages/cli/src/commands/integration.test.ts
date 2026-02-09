import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Command } from "commander";

const mockFetch = vi.fn();
globalThis.fetch = mockFetch;

const { registerIntegrationCommand } = await import("./integration.js");

describe("integration command", () => {
  let program: Command;
  let logSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    program = new Command();
    program.exitOverride();
    registerIntegrationCommand(program);
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    process.exitCode = undefined;
  });

  afterEach(() => {
    logSpy.mockRestore();
    errorSpy.mockRestore();
    process.exitCode = undefined;
  });

  it("lists integrations in table format", async () => {
    const repos = [
      {
        id: "int-1",
        repoUrl: "https://github.com/org/repo",
        createdAt: "2026-01-15T00:00:00Z",
      },
    ];

    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(repos),
    });

    await program.parseAsync(["node", "clawsec", "integration", "list"]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("ID");
    expect(output).toContain("REPO");
    expect(output).toContain("CREATED");
    expect(output).toContain("int-1");
    expect(output).toContain("https://github.com/org/repo");
  });

  it("lists integrations as JSON with --json flag", async () => {
    const repos = [
      {
        id: "int-1",
        repoUrl: "https://github.com/org/repo",
        createdAt: "2026-01-15T00:00:00Z",
      },
    ];

    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(repos),
    });

    await program.parseAsync(["node", "clawsec", "integration", "list", "--json"]);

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
    expect(parsed[0].id).toBe("int-1");
  });

  it("adds an integration and shows webhook secret", async () => {
    const created = {
      id: "int-new",
      repoUrl: "https://github.com/org/repo",
      webhookSecret: "whsec_abc123",
      createdAt: "2026-02-09T00:00:00Z",
    };

    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(created),
    });

    await program.parseAsync([
      "node", "clawsec", "integration", "add",
      "--repo", "https://github.com/org/repo",
    ]);

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/github/repos"),
      expect.objectContaining({ method: "POST" }),
    );

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Integration added: int-new");
    expect(output).toContain("Webhook secret: whsec_abc123");
  });

  it("removes an integration", async () => {
    mockFetch.mockResolvedValue({ ok: true });

    await program.parseAsync(["node", "clawsec", "integration", "remove", "int-1"]);

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/github/repos/int-1"),
      expect.objectContaining({ method: "DELETE" }),
    );

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Integration int-1 removed.");
  });

  it("shows 'No integrations found.' when list is empty", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    });

    await program.parseAsync(["node", "clawsec", "integration", "list"]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("No integrations found.");
  });

  it("handles API errors on list", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
    });

    await program.parseAsync(["node", "clawsec", "integration", "list"]);

    const output = errorSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Error: 401");
    expect(process.exitCode).toBe(1);
  });

  it("handles API errors on add", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 409,
      statusText: "Conflict",
    });

    await program.parseAsync([
      "node", "clawsec", "integration", "add",
      "--repo", "https://github.com/org/repo",
    ]);

    const output = errorSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Error: 409");
    expect(process.exitCode).toBe(1);
  });
});
