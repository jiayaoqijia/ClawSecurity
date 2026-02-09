import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("execa", () => ({
  execa: vi.fn().mockResolvedValue({ stdout: "output", stderr: "", exitCode: 0 }),
}));

vi.mock("node:fs/promises", () => ({
  readFile: vi.fn().mockResolvedValue("file content"),
  writeFile: vi.fn().mockResolvedValue(undefined),
  mkdir: vi.fn().mockResolvedValue(undefined),
}));

const { execa } = await import("execa");
const { readFile, writeFile, mkdir } = await import("node:fs/promises");
const { createLocalSandbox } = await import("./local-sandbox.js");

describe("local-sandbox", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("exec delegates to execa", async () => {
    const provider = createLocalSandbox();
    const result = await provider.exec("git", ["status"]);

    expect(execa).toHaveBeenCalledWith("git", ["status"]);
    expect(result).toEqual({ stdout: "output", stderr: "", exitCode: 0 });
  });

  it("exec uses empty args when none provided", async () => {
    const provider = createLocalSandbox();
    await provider.exec("pwd");

    expect(execa).toHaveBeenCalledWith("pwd", []);
  });

  it("upload creates directory and writes file", async () => {
    const provider = createLocalSandbox();
    await provider.upload("/tmp/sandbox/test.txt", "hello");

    expect(mkdir).toHaveBeenCalledWith("/tmp/sandbox", { recursive: true });
    expect(writeFile).toHaveBeenCalledWith("/tmp/sandbox/test.txt", "hello");
  });

  it("download reads file content", async () => {
    const provider = createLocalSandbox();
    const content = await provider.download("/tmp/test.txt");

    expect(readFile).toHaveBeenCalledWith("/tmp/test.txt", "utf-8");
    expect(content).toBe("file content");
  });

  it("destroy is a no-op", async () => {
    const provider = createLocalSandbox();
    // Should not throw
    await provider.destroy();
  });
});
