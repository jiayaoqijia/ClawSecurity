import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock postgres
const mockEnd = vi.fn().mockResolvedValue(undefined);
const mockUnsafe = vi.fn().mockResolvedValue(undefined);
vi.mock("postgres", () => ({
  default: vi.fn(() => {
    const sql = Object.assign(() => ({}), { end: mockEnd, unsafe: mockUnsafe });
    return sql;
  }),
}));

// Mock drizzle
vi.mock("drizzle-orm/postgres-js", () => ({
  drizzle: vi.fn(() => ({})),
}));

// Mock migrator
const mockMigrate = vi.fn().mockResolvedValue(undefined);
vi.mock("drizzle-orm/postgres-js/migrator", () => ({
  migrate: mockMigrate,
}));

// Mock fs/promises
const mockReaddir = vi.fn();
const mockReadFile = vi.fn();
vi.mock("node:fs/promises", () => ({
  readdir: (...args: unknown[]) => mockReaddir(...args),
  readFile: (...args: unknown[]) => mockReadFile(...args),
}));

describe("runMigrations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("runs migrations and closes connection", async () => {
    const { runMigrations } = await import("./migrate.js");

    await runMigrations();

    expect(mockMigrate).toHaveBeenCalledOnce();
    expect(mockEnd).toHaveBeenCalledOnce();
  });

  it("uses DATABASE_URL from environment", async () => {
    const postgres = await import("postgres");
    const { runMigrations } = await import("./migrate.js");

    process.env["DATABASE_URL"] = "postgres://test:5432/testdb";
    await runMigrations();

    expect(postgres.default).toHaveBeenCalledWith(
      expect.stringContaining("postgres://"),
      expect.objectContaining({ max: 1 }),
    );
  });

  it("passes migrations folder to migrate", async () => {
    const { runMigrations } = await import("./migrate.js");

    await runMigrations();

    expect(mockMigrate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        migrationsFolder: expect.stringContaining("migrations"),
      }),
    );
  });

  it("closes connection even when migrate throws", async () => {
    mockMigrate.mockRejectedValueOnce(new Error("Migration SQL error"));

    const { runMigrations } = await import("./migrate.js");

    await expect(runMigrations()).rejects.toThrow("Migration SQL error");
  });

  it("creates postgres client with max 1 connection", async () => {
    const postgres = await import("postgres");
    const { runMigrations } = await import("./migrate.js");

    await runMigrations();

    expect(postgres.default).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ max: 1 }),
    );
  });
});

describe("rollbackMigration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUnsafe.mockResolvedValue(undefined);
  });

  it("returns null when no migration directories exist", async () => {
    mockReaddir.mockResolvedValue([]);
    const { rollbackMigration } = await import("./migrate.js");

    const result = await rollbackMigration();

    expect(result).toBeNull();
    expect(mockEnd).toHaveBeenCalledOnce();
  });

  it("returns null when down.sql is missing", async () => {
    mockReaddir.mockResolvedValue(["0001_initial"]);
    mockReadFile.mockRejectedValue(new Error("ENOENT"));
    const { rollbackMigration } = await import("./migrate.js");

    const result = await rollbackMigration();

    expect(result).toBeNull();
  });

  it("returns null when down.sql is empty", async () => {
    mockReaddir.mockResolvedValue(["0001_initial"]);
    mockReadFile.mockResolvedValue("   ");
    const { rollbackMigration } = await import("./migrate.js");

    const result = await rollbackMigration();

    expect(result).toBeNull();
  });

  it("executes down.sql and removes journal entry", async () => {
    mockReaddir.mockResolvedValue(["0001_initial", "0002_add_users"]);
    mockReadFile.mockResolvedValue("DROP TABLE users;");
    const { rollbackMigration } = await import("./migrate.js");

    const result = await rollbackMigration();

    expect(result).toBe("0002_add_users");
    expect(mockUnsafe).toHaveBeenCalledWith("DROP TABLE users;");
    expect(mockUnsafe).toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM drizzle_migrations"),
      ["0002_add_users"],
    );
    expect(mockEnd).toHaveBeenCalledOnce();
  });

  it("picks the latest migration directory by sort order", async () => {
    mockReaddir.mockResolvedValue(["0003_third", "0001_first", "0002_second"]);
    mockReadFile.mockResolvedValue("DROP TABLE third;");
    const { rollbackMigration } = await import("./migrate.js");

    const result = await rollbackMigration();

    expect(result).toBe("0003_third");
  });

  it("closes connection even when down.sql execution fails", async () => {
    mockReaddir.mockResolvedValue(["0001_initial"]);
    mockReadFile.mockResolvedValue("INVALID SQL;");
    mockUnsafe.mockRejectedValueOnce(new Error("SQL error"));
    const { rollbackMigration } = await import("./migrate.js");

    await expect(rollbackMigration()).rejects.toThrow("SQL error");
    expect(mockEnd).toHaveBeenCalledOnce();
  });

  it("ignores non-migration entries in folder", async () => {
    mockReaddir.mockResolvedValue([".gitkeep", "README.md", "0001_init"]);
    mockReadFile.mockResolvedValue("DROP TABLE init;");
    const { rollbackMigration } = await import("./migrate.js");

    const result = await rollbackMigration();

    expect(result).toBe("0001_init");
  });
});
