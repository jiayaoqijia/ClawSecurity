import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Command } from "commander";

// Mock node:fs/promises
vi.mock("node:fs/promises", () => ({
  readFile: vi.fn(),
  writeFile: vi.fn().mockResolvedValue(undefined),
}));

// Mock @clawsec/fixer
vi.mock("@clawsec/fixer", () => ({
  generatePatch: vi.fn(),
}));

// Mock @clawsec/shared
vi.mock("@clawsec/shared", () => ({
  generateId: vi.fn().mockReturnValue("mock-finding-id"),
}));

const { readFile, writeFile } = await import("node:fs/promises");
const { generatePatch } = await import("@clawsec/fixer");
const { registerFixCommand, checkSubscriptionGate, formatFixUsage } = await import("./fix.js");

describe("fix command", () => {
  let program: Command;
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    program = new Command();
    program.exitOverride();
    registerFixCommand(program);
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  it("generates and displays a patch for a finding", async () => {
    vi.mocked(readFile).mockResolvedValue('const x = eval("code");');
    vi.mocked(generatePatch).mockResolvedValue({
      patch: "--- a/file.ts\n+++ b/file.ts\n@@ -1 +1 @@\n-eval\n+JSON.parse",
      confidence: "medium",
      description: "Replace eval with JSON.parse",
    });

    await program.parseAsync(["node", "clawsec", "fix", "src/app.ts", "--finding", "no-eval"]);

    expect(readFile).toHaveBeenCalled();
    expect(generatePatch).toHaveBeenCalled();
    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Confidence: medium");
    expect(output).toContain("Replace eval with JSON.parse");
  });

  it("prints no-fix message for low confidence without diff markers", async () => {
    vi.mocked(readFile).mockResolvedValue("const x = 1;");
    vi.mocked(generatePatch).mockResolvedValue({
      patch: "no changes",
      confidence: "low",
      description: "No automatic fix available.",
    });

    await program.parseAsync(["node", "clawsec", "fix", "src/app.ts", "--finding", "unknown-rule"]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("No automatic fix available for this rule.");
  });

  it("saves patch to file with --output option", async () => {
    vi.mocked(readFile).mockResolvedValue("const key = 'secret';");
    vi.mocked(generatePatch).mockResolvedValue({
      patch: "--- a/f.ts\n+++ b/f.ts\n@@ -1 +1 @@\n-secret\n+env",
      confidence: "high",
      description: "Use env var",
    });

    await program.parseAsync([
      "node",
      "clawsec",
      "fix",
      "src/config.ts",
      "--finding",
      "hardcoded-secret",
      "--output",
      "/tmp/fix.patch",
    ]);

    expect(writeFile).toHaveBeenCalledWith(
      "/tmp/fix.patch",
      expect.stringContaining("---"),
      "utf-8",
    );
    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Patch saved to");
  });

  it("requires --finding option", async () => {
    vi.mocked(readFile).mockResolvedValue("code");

    await expect(
      program.parseAsync(["node", "clawsec", "fix", "src/app.ts"]),
    ).rejects.toThrow();
  });

  it("requires path argument", async () => {
    await expect(
      program.parseAsync(["node", "clawsec", "fix", "--finding", "xss"]),
    ).rejects.toThrow();
  });

  it("applies fix with --apply option", async () => {
    const sourceCode = 'line1\nconst secret = "mykey12345678";\nline3';
    vi.mocked(readFile).mockResolvedValue(sourceCode);
    vi.mocked(generatePatch).mockResolvedValue({
      patch: '--- a/src/config.ts\n+++ b/src/config.ts\n@@ -1,3 +1,3 @@\n line1\n-const secret = "mykey12345678";\n+const secret = process.env.SECRET ?? "";\n line3',
      confidence: "high",
      description: "Use env var",
    });

    await program.parseAsync([
      "node",
      "clawsec",
      "fix",
      "src/config.ts",
      "--finding",
      "hardcoded-secret",
      "--apply",
    ]);

    // generatePatch is called twice: once for display, once for apply
    expect(generatePatch).toHaveBeenCalledTimes(2);
  });

  it("blocks free tier users with subscription check", async () => {
    vi.mocked(readFile).mockResolvedValue("code");

    const sub = JSON.stringify({ tier: "free", fixesUsedThisMonth: 0, fixesRemaining: 0 });
    await program.parseAsync([
      "node", "clawsec", "fix", "src/app.ts",
      "--finding", "xss",
      "--subscription", sub,
    ]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Subscription required");
    expect(output).toContain("https://clawsec.dev/pricing");
    expect(generatePatch).not.toHaveBeenCalled();
  });

  it("blocks pro tier users at limit", async () => {
    vi.mocked(readFile).mockResolvedValue("code");

    const sub = JSON.stringify({ tier: "pro", fixesUsedThisMonth: 5, fixesRemaining: 0 });
    await program.parseAsync([
      "node", "clawsec", "fix", "src/app.ts",
      "--finding", "xss",
      "--subscription", sub,
    ]);

    const output = logSpy.mock.calls.map((c: unknown[]) => c[0]).join("\n");
    expect(output).toContain("Fix limit reached");
    expect(output).toContain("Upgrade to Enterprise");
    expect(generatePatch).not.toHaveBeenCalled();
  });

  it("allows pro tier users with remaining fixes", async () => {
    vi.mocked(readFile).mockResolvedValue('const x = eval("code");');
    vi.mocked(generatePatch).mockResolvedValue({
      patch: "--- a/file.ts\n+++ b/file.ts\n@@ -1 +1 @@\n-eval\n+JSON.parse",
      confidence: "medium",
      description: "Replace eval",
    });

    const sub = JSON.stringify({ tier: "pro", fixesUsedThisMonth: 3, fixesRemaining: 2 });
    await program.parseAsync([
      "node", "clawsec", "fix", "src/app.ts",
      "--finding", "no-eval",
      "--subscription", sub,
    ]);

    expect(generatePatch).toHaveBeenCalled();
  });

  it("allows enterprise tier users", async () => {
    vi.mocked(readFile).mockResolvedValue('const x = eval("code");');
    vi.mocked(generatePatch).mockResolvedValue({
      patch: "--- a/file.ts\n+++ b/file.ts\n@@ -1 +1 @@\n-eval\n+JSON.parse",
      confidence: "medium",
      description: "Replace eval",
    });

    const sub = JSON.stringify({ tier: "enterprise", fixesUsedThisMonth: 0, fixesRemaining: -1 });
    await program.parseAsync([
      "node", "clawsec", "fix", "src/app.ts",
      "--finding", "no-eval",
      "--subscription", sub,
    ]);

    expect(generatePatch).toHaveBeenCalled();
  });
});

describe("checkSubscriptionGate", () => {
  it("returns error for free tier", () => {
    const msg = checkSubscriptionGate({ tier: "free", fixesUsedThisMonth: 0, fixesRemaining: 0 });
    expect(msg).toContain("Subscription required");
  });

  it("returns error for pro tier at limit", () => {
    const msg = checkSubscriptionGate({ tier: "pro", fixesUsedThisMonth: 5, fixesRemaining: 0 });
    expect(msg).toContain("Fix limit reached");
  });

  it("returns null for pro tier with remaining", () => {
    const msg = checkSubscriptionGate({ tier: "pro", fixesUsedThisMonth: 3, fixesRemaining: 2 });
    expect(msg).toBeNull();
  });

  it("returns null for enterprise tier", () => {
    const msg = checkSubscriptionGate({ tier: "enterprise", fixesUsedThisMonth: 100, fixesRemaining: -1 });
    expect(msg).toBeNull();
  });
});

describe("formatFixUsage", () => {
  it("formats enterprise usage", () => {
    const msg = formatFixUsage({ tier: "enterprise", fixesUsedThisMonth: 10, fixesRemaining: -1 });
    expect(msg).toContain("Unlimited");
  });

  it("formats pro usage", () => {
    const msg = formatFixUsage({ tier: "pro", fixesUsedThisMonth: 3, fixesRemaining: 2 });
    expect(msg).toContain("1/5 fixes remaining");
  });
});
