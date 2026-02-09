import { describe, it, expect, vi, beforeEach } from "vitest";

const mockRun = vi.fn().mockResolvedValue({ stdout: "ok", stderr: "", exitCode: 0 });
const mockWrite = vi.fn().mockResolvedValue(undefined);
const mockRead = vi.fn().mockResolvedValue("file content");
const mockKill = vi.fn().mockResolvedValue(true);

vi.mock("e2b", () => ({
  Sandbox: {
    create: vi.fn().mockResolvedValue({
      commands: { run: mockRun },
      files: { write: mockWrite, read: mockRead },
      kill: mockKill,
    }),
  },
}));

const { createE2BSandbox } = await import("./e2b-sandbox.js");

describe("e2b-sandbox", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a sandbox with the given API key", async () => {
    const { Sandbox } = await import("e2b");
    const provider = await createE2BSandbox({ apiKey: "test-key" });

    expect(Sandbox.create).toHaveBeenCalledWith("base", {
      apiKey: "test-key",
      timeoutMs: 300000,
    });
    expect(provider).toBeDefined();
  });

  it("throws when no API key is available", async () => {
    const originalEnv = process.env["E2B_API_KEY"];
    delete process.env["E2B_API_KEY"];

    await expect(createE2BSandbox()).rejects.toThrow("E2B_API_KEY is required");

    process.env["E2B_API_KEY"] = originalEnv;
  });

  it("exec runs command in sandbox", async () => {
    const provider = await createE2BSandbox({ apiKey: "test-key" });
    const result = await provider.exec("ls", ["-la"]);

    expect(mockRun).toHaveBeenCalledWith("ls -la", { timeoutMs: 300000 });
    expect(result).toEqual({ stdout: "ok", stderr: "", exitCode: 0 });
  });

  it("exec runs command without args", async () => {
    const provider = await createE2BSandbox({ apiKey: "test-key" });
    await provider.exec("pwd");

    expect(mockRun).toHaveBeenCalledWith("pwd", { timeoutMs: 300000 });
  });

  it("upload writes content to sandbox filesystem", async () => {
    const provider = await createE2BSandbox({ apiKey: "test-key" });
    await provider.upload("/tmp/test.txt", "hello");

    expect(mockWrite).toHaveBeenCalledWith("/tmp/test.txt", "hello");
  });

  it("download reads content from sandbox filesystem", async () => {
    const provider = await createE2BSandbox({ apiKey: "test-key" });
    const content = await provider.download("/tmp/test.txt");

    expect(mockRead).toHaveBeenCalledWith("/tmp/test.txt", { format: "text" });
    expect(content).toBe("file content");
  });

  it("destroy kills the sandbox", async () => {
    const provider = await createE2BSandbox({ apiKey: "test-key" });
    await provider.destroy();

    expect(mockKill).toHaveBeenCalled();
  });

  it("uses custom template and timeout", async () => {
    const { Sandbox } = await import("e2b");
    await createE2BSandbox({
      apiKey: "test-key",
      template: "custom-template",
      timeoutMs: 60000,
    });

    expect(Sandbox.create).toHaveBeenCalledWith("custom-template", {
      apiKey: "test-key",
      timeoutMs: 60000,
    });
  });
});
