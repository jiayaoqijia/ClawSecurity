import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";

const mockE2BSandbox = {
  exec: vi.fn(),
  upload: vi.fn(),
  download: vi.fn(),
  destroy: vi.fn(),
};
const mockLocalSandbox = {
  exec: vi.fn(),
  upload: vi.fn(),
  download: vi.fn(),
  destroy: vi.fn(),
};

vi.mock("./e2b-sandbox.js", () => ({
  createE2BSandbox: vi.fn().mockResolvedValue(mockE2BSandbox),
}));

vi.mock("./local-sandbox.js", () => ({
  createLocalSandbox: vi.fn().mockReturnValue(mockLocalSandbox),
}));

const { createSandboxProvider } = await import("./factory.js");

describe("createSandboxProvider", () => {
  const originalEnv = process.env["E2B_API_KEY"];

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env["E2B_API_KEY"];
  });

  afterAll(() => {
    if (originalEnv !== undefined) {
      process.env["E2B_API_KEY"] = originalEnv;
    }
  });

  it("returns E2B sandbox when apiKey is provided in opts", async () => {
    const provider = await createSandboxProvider({ apiKey: "test-key" });
    const { createE2BSandbox } = await import("./e2b-sandbox.js");

    expect(createE2BSandbox).toHaveBeenCalledWith({ apiKey: "test-key" });
    expect(provider).toBe(mockE2BSandbox);
  });

  it("returns E2B sandbox when E2B_API_KEY env var is set", async () => {
    process.env["E2B_API_KEY"] = "env-key";
    const provider = await createSandboxProvider();
    const { createE2BSandbox } = await import("./e2b-sandbox.js");

    expect(createE2BSandbox).toHaveBeenCalledWith({ apiKey: "env-key" });
    expect(provider).toBe(mockE2BSandbox);
  });

  it("returns local sandbox when no E2B_API_KEY is available", async () => {
    const provider = await createSandboxProvider();
    const { createLocalSandbox } = await import("./local-sandbox.js");

    expect(createLocalSandbox).toHaveBeenCalled();
    expect(provider).toBe(mockLocalSandbox);
  });
});
