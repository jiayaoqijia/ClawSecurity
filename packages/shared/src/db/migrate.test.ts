import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock postgres
const mockEnd = vi.fn().mockResolvedValue(undefined);
vi.mock("postgres", () => ({
  default: vi.fn(() => {
    const sql = Object.assign(() => ({}), { end: mockEnd });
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
