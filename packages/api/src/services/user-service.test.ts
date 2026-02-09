import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock bcryptjs
vi.mock("bcryptjs", () => ({
  hash: vi.fn(async (value: string) => `hashed:${value}`),
  compare: vi.fn(async (a: string, b: string) => b === `hashed:${a}`),
}));

// Mock crypto
vi.mock("node:crypto", () => ({
  randomBytes: vi.fn(() => ({
    toString: () => "a".repeat(64),
  })),
}));

// Mock db
const mockInsert = vi.fn();
const mockSelect = vi.fn();
const mockDelete = vi.fn();

vi.mock("../db/index.js", () => ({
  db: {
    insert: (...args: unknown[]) => mockInsert(...args),
    select: (...args: unknown[]) => mockSelect(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
  },
}));

vi.mock("../db/schema.js", () => ({
  users: { id: "id", email: "email" },
  apiKeys: { id: "id", userId: "user_id" },
}));

// Chain helpers for drizzle-style query building
function chainReturning(data: unknown[]) {
  return {
    values: vi.fn().mockReturnValue({
      returning: vi.fn().mockResolvedValue(data),
    }),
  };
}

function chainWhere(data: unknown[]) {
  return {
    from: vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue(data),
    }),
  };
}

function chainDeleteWhere() {
  return {
    where: vi.fn().mockResolvedValue(undefined),
  };
}

describe("user-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("createUser", () => {
    it("creates a user with hashed password", async () => {
      const mockUser = {
        id: "user-001",
        email: "test@example.com",
        passwordHash: "hashed:secret123",
        name: "Test",
        role: "user",
        apiKey: null,
        createdAt: new Date("2026-01-15"),
        updatedAt: new Date("2026-01-15"),
      };
      mockInsert.mockReturnValue(chainReturning([mockUser]));

      const { createUser } = await import("./user-service.js");
      const result = await createUser({
        email: "Test@Example.com",
        password: "secret123",
        name: "Test",
      });

      expect(result.id).toBe("user-001");
      expect(result.email).toBe("test@example.com");
      expect(result.name).toBe("Test");
      expect(result.role).toBe("user");
      expect(result).not.toHaveProperty("passwordHash");
    });

    it("throws when insert fails", async () => {
      mockInsert.mockReturnValue(chainReturning([]));

      const { createUser } = await import("./user-service.js");
      await expect(
        createUser({ email: "x@y.com", password: "12345678" }),
      ).rejects.toThrow("Failed to create user");
    });
  });

  describe("findByEmail", () => {
    it("returns user when found", async () => {
      const mockUser = {
        id: "user-001",
        email: "test@example.com",
        passwordHash: "hashed:pw",
        name: null,
        role: "user",
        apiKey: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockSelect.mockReturnValue(chainWhere([mockUser]));

      const { findByEmail } = await import("./user-service.js");
      const result = await findByEmail("Test@Example.com");
      expect(result).toEqual(mockUser);
    });

    it("returns null when not found", async () => {
      mockSelect.mockReturnValue(chainWhere([]));

      const { findByEmail } = await import("./user-service.js");
      const result = await findByEmail("missing@example.com");
      expect(result).toBeNull();
    });
  });

  describe("findById", () => {
    it("returns user when found", async () => {
      const mockUser = {
        id: "user-001",
        email: "test@example.com",
        passwordHash: "hashed:pw",
        name: null,
        role: "user",
        apiKey: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockSelect.mockReturnValue(chainWhere([mockUser]));

      const { findById } = await import("./user-service.js");
      const result = await findById("user-001");
      expect(result).toEqual(mockUser);
    });

    it("returns null when not found", async () => {
      mockSelect.mockReturnValue(chainWhere([]));

      const { findById } = await import("./user-service.js");
      const result = await findById("nonexistent");
      expect(result).toBeNull();
    });
  });

  describe("validatePassword", () => {
    it("returns true for matching password", async () => {
      const { validatePassword } = await import("./user-service.js");
      const user = {
        id: "u1",
        email: "a@b.com",
        passwordHash: "hashed:mypassword",
        name: null,
        role: "user",
        apiKey: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const result = await validatePassword(user as any, "mypassword");
      expect(result).toBe(true);
    });

    it("returns false for wrong password", async () => {
      const { validatePassword } = await import("./user-service.js");
      const user = {
        id: "u1",
        email: "a@b.com",
        passwordHash: "hashed:mypassword",
        name: null,
        role: "user",
        apiKey: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const result = await validatePassword(user as any, "wrongpassword");
      expect(result).toBe(false);
    });
  });

  describe("createApiKey", () => {
    it("creates an API key and returns raw key", async () => {
      const mockRecord = {
        id: "key-001",
        userId: "user-001",
        keyHash: "hashed:" + "a".repeat(64),
        name: "my-key",
        expiresAt: null,
        createdAt: new Date("2026-01-15"),
      };
      mockInsert.mockReturnValue(chainReturning([mockRecord]));

      const { createApiKey } = await import("./user-service.js");
      const result = await createApiKey("user-001", "my-key");

      expect(result.key).toBe("a".repeat(64));
      expect(result.record.id).toBe("key-001");
      expect(result.record.name).toBe("my-key");
      expect(result.record.userId).toBe("user-001");
    });

    it("throws when insert fails", async () => {
      mockInsert.mockReturnValue(chainReturning([]));

      const { createApiKey } = await import("./user-service.js");
      await expect(createApiKey("user-001", "test")).rejects.toThrow(
        "Failed to create API key",
      );
    });
  });

  describe("deleteApiKey", () => {
    it("deletes a key belonging to the user", async () => {
      const mockRow = { id: "key-001", userId: "user-001" };
      mockSelect.mockReturnValue(chainWhere([mockRow]));
      mockDelete.mockReturnValue(chainDeleteWhere());

      const { deleteApiKey } = await import("./user-service.js");
      const result = await deleteApiKey("key-001", "user-001");
      expect(result).toBe(true);
    });

    it("returns false for non-existent key", async () => {
      mockSelect.mockReturnValue(chainWhere([]));

      const { deleteApiKey } = await import("./user-service.js");
      const result = await deleteApiKey("missing", "user-001");
      expect(result).toBe(false);
    });

    it("returns false when key belongs to another user", async () => {
      const mockRow = { id: "key-001", userId: "other-user" };
      mockSelect.mockReturnValue(chainWhere([mockRow]));

      const { deleteApiKey } = await import("./user-service.js");
      const result = await deleteApiKey("key-001", "user-001");
      expect(result).toBe(false);
    });
  });

  describe("listApiKeys", () => {
    it("returns api keys for user", async () => {
      const mockKeys = [
        {
          id: "key-001",
          userId: "user-001",
          keyHash: "xxx",
          name: "primary",
          expiresAt: null,
          createdAt: new Date("2026-01-15"),
        },
      ];
      mockSelect.mockReturnValue(chainWhere(mockKeys));

      const { listApiKeys } = await import("./user-service.js");
      const result = await listApiKeys("user-001");
      expect(result).toHaveLength(1);
      expect(result[0]!.name).toBe("primary");
      expect(result[0]).not.toHaveProperty("keyHash");
    });

    it("returns empty array when no keys", async () => {
      mockSelect.mockReturnValue(chainWhere([]));

      const { listApiKeys } = await import("./user-service.js");
      const result = await listApiKeys("user-001");
      expect(result).toEqual([]);
    });
  });

  describe("toPublicUser", () => {
    it("strips sensitive fields", async () => {
      const { toPublicUser } = await import("./user-service.js");
      const user = {
        id: "u1",
        email: "a@b.com",
        passwordHash: "secret",
        name: "Test",
        role: "user",
        apiKey: "key",
        createdAt: new Date("2026-01-15"),
        updatedAt: new Date("2026-01-15"),
      };
      const result = toPublicUser(user as any);
      expect(result).not.toHaveProperty("passwordHash");
      expect(result).not.toHaveProperty("apiKey");
      expect(result.id).toBe("u1");
      expect(result.email).toBe("a@b.com");
    });
  });
});
