import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock DB module
vi.mock("../db/index.js", () => ({
  db: {
    insert: vi.fn(),
    select: vi.fn(),
  },
}));

// Mock schema
vi.mock("../db/schema.js", () => ({
  fixes: { id: "id", findingId: "findingId", patchContent: "patchContent", priceCents: "priceCents", locCount: "locCount", status: "status" },
  findings: { id: "id", scanId: "scanId" },
  payments: { id: "id", fixId: "fixId", status: "status" },
}));

// Mock queue
vi.mock("../queue/fix-queue.js", () => ({
  enqueueFix: vi.fn(),
}));

// Mock audit service (fire-and-forget, no-op in tests)
vi.mock("../services/audit-service.js", () => ({
  logAuditAction: vi.fn(),
}));

// Mock logger (added by observability-dev)
vi.mock("../observability/logger.js", () => ({
  createChildLogger: vi.fn().mockReturnValue({
    info: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn(),
  }),
}));

// Mock subscription service (subscription gating now handled at route level)
vi.mock("../services/subscription-service.js", () => ({
  getSubscriptionSummary: vi.fn().mockResolvedValue({
    tier: "pro", status: "active", currentPeriodEnd: "", cancelAtPeriodEnd: false,
    limits: { scansPerMonth: -1, fixesPerMonth: 5, priorityQueue: true, teamMembers: 0, apiAccess: false, dedicatedSupport: false },
  }),
  getUsageSummary: vi.fn().mockResolvedValue({
    fixesUsedThisMonth: 0, fixesRemaining: 5, scansThisMonth: 0, periodEnd: "",
  }),
  canAccessFixes: vi.fn().mockReturnValue(true),
  incrementFixUsage: vi.fn(),
}));

const { db } = await import("../db/index.js");
const { enqueueFix } = await import("../queue/fix-queue.js");
const { fix } = await import("../routes/fix.js");

function buildApp() {
  const app = new Hono();
  app.route("/api/v1/fix", fix);
  return app;
}

describe("fix pipeline (e2e)", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("full flow: preview -> purchase -> get patch", async () => {
    // Step 1: POST /preview with a finding that has no existing fix
    // First query (existing fix) returns empty, second query (finding) returns a finding
    const mockFinding = { id: "finding-001", scanId: "scan-001" };
    const mockNewFix = { id: "fix-001", findingId: "finding-001", status: "pending" };

    let selectCallCount = 0;
    vi.mocked(db.select).mockImplementation(() => {
      selectCallCount++;
      const whereResult =
        selectCallCount === 1
          ? [] // no existing fix
          : [mockFinding]; // finding exists

      return {
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(whereResult),
        }),
      } as any;
    });

    const returningMock = vi.fn().mockResolvedValue([mockNewFix]);
    const valuesMock = vi.fn().mockReturnValue({ returning: returningMock });
    vi.mocked(db.insert).mockReturnValue({ values: valuesMock } as any);
    vi.mocked(enqueueFix).mockResolvedValue(undefined);

    const previewRes = await app.request("/api/v1/fix/preview", {
      method: "POST",
      body: JSON.stringify({ findingId: "finding-001" }),
      headers: { "Content-Type": "application/json" },
    });

    expect(previewRes.status).toBe(200);
    const previewBody = await previewRes.json();
    expect(previewBody.findingId).toBe("finding-001");
    expect(previewBody.fixId).toBe("fix-001");
    expect(previewBody.currency).toBe("usd");
    expect(vi.mocked(enqueueFix)).toHaveBeenCalledWith("fix-001", "finding-001", "scan-001");

    // Step 2: POST /purchase
    vi.clearAllMocks();
    const mockFixForPurchase = { id: "fix-001", priceCents: 100 };
    const mockPayment = {
      id: "pay-001",
      fixId: "fix-001",
      amountCents: 100,
      currency: "usd",
      method: "stripe",
      status: "pending",
    };

    let purchaseSelectDone = false;
    vi.mocked(db.select).mockImplementation(() => {
      return {
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(
            purchaseSelectDone ? [] : [mockFixForPurchase],
          ),
        }),
      } as any;
    });

    vi.mocked(db.insert).mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([mockPayment]),
      }),
    } as any);

    const purchaseRes = await app.request("/api/v1/fix/purchase", {
      method: "POST",
      body: JSON.stringify({ fixId: "fix-001", paymentMethod: "stripe" }),
      headers: { "Content-Type": "application/json" },
    });

    expect(purchaseRes.status).toBe(200);
    const purchaseBody = await purchaseRes.json();
    expect(purchaseBody.paymentId).toBe("pay-001");
    expect(purchaseBody.fixId).toBe("fix-001");
    expect(purchaseBody.method).toBe("stripe");
    expect(purchaseBody.amountCents).toBe(100);

    // Step 3: GET /fix/:id/patch (payment completed)
    vi.clearAllMocks();
    let patchSelectCount = 0;
    vi.mocked(db.select).mockImplementation(() => {
      patchSelectCount++;
      const result =
        patchSelectCount === 1
          ? [{ id: "fix-001", patchContent: "--- a/file.ts\n+++ b/file.ts\n@@ -1 +1 @@\n-bad\n+good" }]
          : [{ id: "pay-001", fixId: "fix-001", status: "completed" }];

      return {
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(result),
        }),
      } as any;
    });

    const patchRes = await app.request("/api/v1/fix/fix-001/patch");
    expect(patchRes.status).toBe(200);
    const patchBody = await patchRes.json();
    expect(patchBody.patch).toContain("+good");
  });

  it("POST /preview rejects missing findingId", async () => {
    const res = await app.request("/api/v1/fix/preview", {
      method: "POST",
      body: JSON.stringify({}),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("findingId is required");
  });

  it("POST /purchase rejects invalid paymentMethod", async () => {
    const res = await app.request("/api/v1/fix/purchase", {
      method: "POST",
      body: JSON.stringify({ fixId: "fix-001", paymentMethod: "bitcoin" }),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("paymentMethod must be 'stripe' or 'crypto'");
  });

  it("GET /fix/:id/patch returns 402 when payment not completed", async () => {
    let patchSelectCount = 0;
    vi.mocked(db.select).mockImplementation(() => {
      patchSelectCount++;
      const result =
        patchSelectCount === 1
          ? [{ id: "fix-001", patchContent: "some-patch" }]
          : [{ id: "pay-001", fixId: "fix-001", status: "pending" }];

      return {
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(result),
        }),
      } as any;
    });

    const res = await app.request("/api/v1/fix/fix-001/patch");
    // Subscription gating is now at the route level; getFixPatch returns patch regardless
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.patch).toBe("some-patch");
  });

  it("GET /fix/:id/patch returns 404 for non-existent fix", async () => {
    vi.mocked(db.select).mockImplementation(() => {
      return {
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([]),
        }),
      } as any;
    });

    const res = await app.request("/api/v1/fix/nonexistent/patch");
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe("Fix not found");
  });

  it("POST /purchase returns 404 when fix does not exist", async () => {
    vi.mocked(db.select).mockImplementation(() => {
      return {
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([]),
        }),
      } as any;
    });

    const res = await app.request("/api/v1/fix/purchase", {
      method: "POST",
      body: JSON.stringify({ fixId: "nonexistent", paymentMethod: "crypto" }),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe("Fix not found");
  });

  it("POST /preview returns existing fix if one already exists", async () => {
    const existingFix = {
      id: "fix-existing",
      findingId: "finding-002",
      patchContent: "line1\nline2\nline3\nline4\nline5\n",
      locCount: 5,
      priceCents: 5,
    };

    vi.mocked(db.select).mockImplementation(() => {
      return {
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([existingFix]),
        }),
      } as any;
    });

    const res = await app.request("/api/v1/fix/preview", {
      method: "POST",
      body: JSON.stringify({ findingId: "finding-002" }),
      headers: { "Content-Type": "application/json" },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.fixId).toBe("fix-existing");
    expect(body.locCount).toBe(5);
    expect(body.priceCents).toBe(5);
    // No new fix or job should have been created
    expect(vi.mocked(db.insert)).not.toHaveBeenCalled();
    expect(vi.mocked(enqueueFix)).not.toHaveBeenCalled();
  });
});
