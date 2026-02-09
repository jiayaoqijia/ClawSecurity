import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the db module before importing audit service
vi.mock("../db/index.js", () => ({
  db: {
    insert: vi.fn(),
  },
}));

vi.mock("../db/schema.js", () => ({
  auditLogs: { _: "auditLogs" },
}));

const { db } = await import("../db/index.js");
const { logAuditAction } = await import("./audit-service.js");

describe("audit-service", () => {
  let mockValues: ReturnType<typeof vi.fn>;
  let mockThen: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();

    mockThen = vi.fn().mockReturnValue({ catch: vi.fn() });
    mockValues = vi.fn().mockReturnValue({ then: mockThen });
    vi.mocked(db.insert).mockReturnValue({ values: mockValues } as never);
  });

  it("inserts an audit log with all fields", () => {
    logAuditAction({
      userId: "user-123",
      action: "scan.created",
      resource: "scan",
      resourceId: "scan-456",
      details: { repoUrl: "https://github.com/test/repo" },
      ipAddress: "1.2.3.4",
      userAgent: "Mozilla/5.0",
    });

    expect(db.insert).toHaveBeenCalled();
    expect(mockValues).toHaveBeenCalledWith({
      userId: "user-123",
      action: "scan.created",
      resource: "scan",
      resourceId: "scan-456",
      details: { repoUrl: "https://github.com/test/repo" },
      ipAddress: "1.2.3.4",
      userAgent: "Mozilla/5.0",
    });
  });

  it("defaults nullable fields to null", () => {
    logAuditAction({
      action: "auth.login",
      resource: "auth",
    });

    expect(mockValues).toHaveBeenCalledWith({
      userId: null,
      action: "auth.login",
      resource: "auth",
      resourceId: null,
      details: null,
      ipAddress: null,
      userAgent: null,
    });
  });

  it("does not throw when db insert fails", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    // Simulate a failing promise
    const catchFn = vi.fn().mockImplementation((handler: (e: unknown) => void) => {
      handler(new Error("DB connection error"));
    });
    mockThen.mockReturnValue({ catch: catchFn });

    expect(() => {
      logAuditAction({
        action: "scan.created",
        resource: "scan",
      });
    }).not.toThrow();

    expect(consoleError).toHaveBeenCalledWith(
      "Failed to write audit log:",
      expect.any(Error),
    );

    consoleError.mockRestore();
  });

  it("fires and forgets without blocking", () => {
    // The function should return void (undefined) immediately
    const result = logAuditAction({
      action: "fix.purchased",
      resource: "fix",
      resourceId: "fix-789",
    });

    expect(result).toBeUndefined();
    expect(db.insert).toHaveBeenCalled();
  });

  it("handles all defined audit actions", () => {
    const actions = [
      "scan.created",
      "scan.viewed",
      "fix.previewed",
      "fix.purchased",
      "fix.downloaded",
      "auth.login",
      "auth.register",
      "auth.api_key_created",
    ] as const;

    for (const action of actions) {
      vi.clearAllMocks();
      mockThen = vi.fn().mockReturnValue({ catch: vi.fn() });
      mockValues = vi.fn().mockReturnValue({ then: mockThen });
      vi.mocked(db.insert).mockReturnValue({ values: mockValues } as never);

      logAuditAction({ action, resource: "test" });
      expect(mockValues).toHaveBeenCalledWith(
        expect.objectContaining({ action }),
      );
    }
  });
});
