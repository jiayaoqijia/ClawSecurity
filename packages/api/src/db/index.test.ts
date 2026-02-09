import { describe, it, expect, vi } from "vitest";

// Mock postgres
vi.mock("postgres", () => ({
  default: vi.fn(() => ({})),
}));

// Mock drizzle
vi.mock("drizzle-orm/postgres-js", () => ({
  drizzle: vi.fn(() => ({
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  })),
}));

// Mock schema
vi.mock("./schema.js", () => ({
  scans: {},
  findings: {},
  fixes: {},
  payments: {},
  workers: {},
  users: {},
  apiKeys: {},
  auditLogs: {},
}));

const { db } = await import("./index.js");
const { drizzle } = await import("drizzle-orm/postgres-js");
const postgres = (await import("postgres")).default;

describe("database initialization", () => {
  it("exports a db instance", () => {
    expect(db).toBeDefined();
  });

  it("calls postgres with a connection string", () => {
    expect(postgres).toHaveBeenCalledWith(expect.any(String));
  });

  it("calls drizzle with the postgres client and schema", () => {
    expect(drizzle).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ schema: expect.any(Object) }),
    );
  });

  it("db has standard query methods", () => {
    expect(typeof db.select).toBe("function");
    expect(typeof db.insert).toBe("function");
    expect(typeof db.update).toBe("function");
    expect(typeof db.delete).toBe("function");
  });
});
