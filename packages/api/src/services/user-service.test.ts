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
const mockUpdate = vi.fn();

vi.mock("../db/index.js", () => ({
  db: {
    insert: (...args: unknown[]) => mockInsert(...args),
    select: (...args: unknown[]) => mockSelect(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
    update: (...args: unknown[]) => mockUpdate(...args),
  },
}));

vi.mock("../db/schema.js", () => ({
  users: { id: "id", email: "email", githubId: "github_id" },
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

  describe("findByGitHubId", () => {
    it("returns user when github id matches", async () => {
      const mockUser = {
        id: "user-gh-001",
        email: "gh@example.com",
        passwordHash: "hashed:random",
        name: "GitHub User",
        role: "user",
        githubId: "gh-12345",
        avatarUrl: "https://example.com/avatar.png",
        apiKey: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockSelect.mockReturnValue(chainWhere([mockUser]));

      const { findByGitHubId } = await import("./user-service.js");
      const result = await findByGitHubId("gh-12345");
      expect(result).toEqual(mockUser);
    });

    it("returns null when github id not found", async () => {
      mockSelect.mockReturnValue(chainWhere([]));

      const { findByGitHubId } = await import("./user-service.js");
      const result = await findByGitHubId("nonexistent-gh-id");
      expect(result).toBeNull();
    });
  });

  describe("createGitHubUser", () => {
    it("creates a user with github details", async () => {
      const mockUser = {
        id: "user-gh-002",
        email: "ghuser@example.com",
        passwordHash: "hashed:" + "a".repeat(64),
        name: "GH User",
        role: "user",
        githubId: "gh-99999",
        avatarUrl: "https://example.com/avatar.png",
        apiKey: null,
        createdAt: new Date("2026-02-01"),
        updatedAt: new Date("2026-02-01"),
      };
      mockInsert.mockReturnValue(chainReturning([mockUser]));

      const { createGitHubUser } = await import("./user-service.js");
      const result = await createGitHubUser({
        email: "GHUser@Example.com",
        name: "GH User",
        githubId: "gh-99999",
        avatarUrl: "https://example.com/avatar.png",
      });

      expect(result.id).toBe("user-gh-002");
      expect(result.email).toBe("ghuser@example.com");
      expect(result.name).toBe("GH User");
      expect(result.role).toBe("user");
      expect(result).not.toHaveProperty("passwordHash");
      expect(result).not.toHaveProperty("githubId");
    });

    it("handles null name and avatarUrl", async () => {
      const mockUser = {
        id: "user-gh-003",
        email: "noname@example.com",
        passwordHash: "hashed:" + "a".repeat(64),
        name: null,
        role: "user",
        githubId: "gh-11111",
        avatarUrl: null,
        apiKey: null,
        createdAt: new Date("2026-02-01"),
        updatedAt: new Date("2026-02-01"),
      };
      mockInsert.mockReturnValue(chainReturning([mockUser]));

      const { createGitHubUser } = await import("./user-service.js");
      const result = await createGitHubUser({
        email: "noname@example.com",
        name: null,
        githubId: "gh-11111",
        avatarUrl: null,
      });

      expect(result.id).toBe("user-gh-003");
      expect(result.name).toBeNull();
    });

    it("throws when insert fails", async () => {
      mockInsert.mockReturnValue(chainReturning([]));

      const { createGitHubUser } = await import("./user-service.js");
      await expect(
        createGitHubUser({
          email: "fail@example.com",
          name: null,
          githubId: "gh-fail",
          avatarUrl: null,
        }),
      ).rejects.toThrow("Failed to create GitHub user");
    });
  });

  describe("linkGitHubAccount", () => {
    it("updates user with github id and avatar", async () => {
      const mockSet = vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      });
      mockUpdate.mockReturnValue({ set: mockSet });

      const { linkGitHubAccount } = await import("./user-service.js");
      await linkGitHubAccount(
        "user-001",
        "gh-linked-123",
        "https://example.com/linked-avatar.png",
      );

      expect(mockUpdate).toHaveBeenCalled();
      expect(mockSet).toHaveBeenCalledWith({
        githubId: "gh-linked-123",
        avatarUrl: "https://example.com/linked-avatar.png",
      });
    });

    it("links with null avatar url", async () => {
      const mockSet = vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      });
      mockUpdate.mockReturnValue({ set: mockSet });

      const { linkGitHubAccount } = await import("./user-service.js");
      await linkGitHubAccount("user-002", "gh-linked-456", null);

      expect(mockSet).toHaveBeenCalledWith({
        githubId: "gh-linked-456",
        avatarUrl: null,
      });
    });
  });

  describe("findByApiKey", () => {
    it("returns user when key matches and is not expired", async () => {
      const mockApiRow = {
        id: "key-100",
        userId: "user-001",
        keyHash: "hashed:my-api-key",
        name: "test-key",
        expiresAt: null,
        createdAt: new Date(),
      };
      const mockUser = {
        id: "user-001",
        email: "apiuser@example.com",
        passwordHash: "hashed:pw",
        name: "API User",
        role: "user",
        apiKey: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // First call returns api keys (no .from().where(), just .from())
      mockSelect
        .mockReturnValueOnce({
          from: vi.fn().mockResolvedValue([mockApiRow]),
        })
        .mockReturnValueOnce(chainWhere([mockUser]));

      const { findByApiKey } = await import("./user-service.js");
      const result = await findByApiKey("my-api-key");
      expect(result).toEqual(mockUser);
    });

    it("returns null when key does not match", async () => {
      const mockApiRow = {
        id: "key-100",
        userId: "user-001",
        keyHash: "hashed:correct-key",
        name: "test-key",
        expiresAt: null,
        createdAt: new Date(),
      };

      mockSelect.mockReturnValueOnce({
        from: vi.fn().mockResolvedValue([mockApiRow]),
      });

      const { findByApiKey } = await import("./user-service.js");
      const result = await findByApiKey("wrong-key");
      expect(result).toBeNull();
    });

    it("returns null when key is expired", async () => {
      const pastDate = new Date("2020-01-01");
      const mockApiRow = {
        id: "key-expired",
        userId: "user-001",
        keyHash: "hashed:expired-key",
        name: "expired-key",
        expiresAt: pastDate,
        createdAt: new Date(),
      };

      mockSelect.mockReturnValueOnce({
        from: vi.fn().mockResolvedValue([mockApiRow]),
      });

      const { findByApiKey } = await import("./user-service.js");
      const result = await findByApiKey("expired-key");
      expect(result).toBeNull();
    });

    it("returns null when no api keys exist", async () => {
      mockSelect.mockReturnValueOnce({
        from: vi.fn().mockResolvedValue([]),
      });

      const { findByApiKey } = await import("./user-service.js");
      const result = await findByApiKey("any-key");
      expect(result).toBeNull();
    });
  });

  describe("createApiKey with expiry", () => {
    it("passes expiresAt date to insert", async () => {
      const expiry = new Date("2027-06-15");
      const mockRecord = {
        id: "key-exp-001",
        userId: "user-001",
        keyHash: "hashed:" + "a".repeat(64),
        name: "expiring-key",
        expiresAt: expiry,
        createdAt: new Date("2026-01-15"),
      };
      const mockValues = vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([mockRecord]),
      });
      mockInsert.mockReturnValue({ values: mockValues });

      const { createApiKey } = await import("./user-service.js");
      const result = await createApiKey("user-001", "expiring-key", expiry);

      expect(result.record.expiresAt).toBe("2027-06-15T00:00:00.000Z");
      expect(mockValues).toHaveBeenCalledWith(
        expect.objectContaining({ expiresAt: expiry }),
      );
    });
  });

  describe("createUser edge cases", () => {
    it("trims and lowercases email with whitespace", async () => {
      const mockUser = {
        id: "user-trim",
        email: "trimmed@example.com",
        passwordHash: "hashed:pw",
        name: null,
        role: "user",
        apiKey: null,
        createdAt: new Date("2026-01-15"),
        updatedAt: new Date("2026-01-15"),
      };
      const mockValues = vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([mockUser]),
      });
      mockInsert.mockReturnValue({ values: mockValues });

      const { createUser } = await import("./user-service.js");
      await createUser({
        email: "  Trimmed@Example.com  ",
        password: "pw",
      });

      expect(mockValues).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "trimmed@example.com",
          name: null,
        }),
      );
    });
  });
});
