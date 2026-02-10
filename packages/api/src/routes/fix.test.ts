import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock the fix service
vi.mock("../services/fix-service.js", () => ({
  getFixPreview: vi.fn(),
  purchaseFix: vi.fn(),
  getFixPatch: vi.fn(),
}));

// Mock audit service (fire-and-forget, no-op in tests)
vi.mock("../services/audit-service.js", () => ({
  logAuditAction: vi.fn(),
}));

// Mock payment module
vi.mock("@clawsec/payment", () => ({
  createCheckoutSession: vi.fn(),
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

// Mock subscription service (subscription gating at route level)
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

const { getFixPreview, purchaseFix, getFixPatch } = await import(
  "../services/fix-service.js"
);
const { fix } = await import("./fix.js");

function buildApp() {
  const app = new Hono();
  app.route("/api/v1/fix", fix);
  return app;
}

describe("fix routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("POST /api/v1/fix/preview", () => {
    it("returns preview for valid findingId", async () => {
      vi.mocked(getFixPreview).mockResolvedValue({
        findingId: "finding-001",
        fixId: "fix-001",
        redactedPatch: "@@@ REDACTED @@@",
        locCount: 10,
        priceCents: 10,
        currency: "usd",
      });

      const res = await app.request("/api/v1/fix/preview", {
        method: "POST",
        body: JSON.stringify({ findingId: "finding-001" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.fixId).toBe("fix-001");
      expect(body.redactedPatch).toBe("@@@ REDACTED @@@");
      expect(body.priceCents).toBe(10);
      expect(vi.mocked(getFixPreview)).toHaveBeenCalledWith("finding-001");
    });

    it("rejects missing findingId with 400", async () => {
      const res = await app.request("/api/v1/fix/preview", {
        method: "POST",
        body: JSON.stringify({}),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("findingId is required");
    });

    it("rejects non-string findingId with 400", async () => {
      const res = await app.request("/api/v1/fix/preview", {
        method: "POST",
        body: JSON.stringify({ findingId: 42 }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("findingId is required");
    });

    it("returns 404 when fix not found for finding", async () => {
      vi.mocked(getFixPreview).mockResolvedValue(null);

      const res = await app.request("/api/v1/fix/preview", {
        method: "POST",
        body: JSON.stringify({ findingId: "nonexistent" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toBe("Fix not found for this finding");
    });
  });

  describe("POST /api/v1/fix/purchase", () => {
    it("creates purchase with valid stripe payment", async () => {
      vi.mocked(purchaseFix).mockResolvedValue({
        paymentId: "pay-001",
        fixId: "fix-001",
        amountCents: 50,
        currency: "usd",
        method: "stripe",
        status: "pending",
      });

      const res = await app.request("/api/v1/fix/purchase", {
        method: "POST",
        body: JSON.stringify({
          fixId: "fix-001",
          paymentMethod: "stripe",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.paymentId).toBe("pay-001");
      expect(body.method).toBe("stripe");
      expect(vi.mocked(purchaseFix)).toHaveBeenCalledWith("fix-001", "stripe");
    });

    it("creates purchase with valid crypto payment", async () => {
      vi.mocked(purchaseFix).mockResolvedValue({
        paymentId: "pay-002",
        fixId: "fix-002",
        amountCents: 100,
        currency: "usd",
        method: "crypto",
        status: "pending",
      });

      const res = await app.request("/api/v1/fix/purchase", {
        method: "POST",
        body: JSON.stringify({
          fixId: "fix-002",
          paymentMethod: "crypto",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.method).toBe("crypto");
    });

    it("rejects missing fixId with 400", async () => {
      const res = await app.request("/api/v1/fix/purchase", {
        method: "POST",
        body: JSON.stringify({ paymentMethod: "stripe" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("fixId is required");
    });

    it("rejects invalid paymentMethod with 400", async () => {
      const res = await app.request("/api/v1/fix/purchase", {
        method: "POST",
        body: JSON.stringify({
          fixId: "fix-001",
          paymentMethod: "paypal",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("paymentMethod must be 'stripe' or 'crypto'");
    });

    it("rejects missing paymentMethod with 400", async () => {
      const res = await app.request("/api/v1/fix/purchase", {
        method: "POST",
        body: JSON.stringify({ fixId: "fix-001" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("paymentMethod must be 'stripe' or 'crypto'");
    });

    it("returns 404 when fix not found", async () => {
      vi.mocked(purchaseFix).mockResolvedValue(null);

      const res = await app.request("/api/v1/fix/purchase", {
        method: "POST",
        body: JSON.stringify({
          fixId: "nonexistent",
          paymentMethod: "stripe",
        }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toBe("Fix not found");
    });
  });

  describe("GET /api/v1/fix/:id/patch", () => {
    it("returns patch when payment is complete", async () => {
      vi.mocked(getFixPatch).mockResolvedValue({
        patch: "--- a/file.ts\n+++ b/file.ts\n@@ ...",
      });

      const res = await app.request("/api/v1/fix/fix-001/patch");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.patch).toBe("--- a/file.ts\n+++ b/file.ts\n@@ ...");
      expect(vi.mocked(getFixPatch)).toHaveBeenCalledWith("fix-001");
    });

    it("returns 404 when fix not found", async () => {
      vi.mocked(getFixPatch).mockResolvedValue({
        error: "Fix not found" as const,
      });

      const res = await app.request("/api/v1/fix/nonexistent/patch");

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toBe("Fix not found");
    });
  });

  describe("POST /api/v1/fix/preview (extended)", () => {
    it("returns redacted diff in preview response", async () => {
      vi.mocked(getFixPreview).mockResolvedValue({
        findingId: "finding-010",
        fixId: "fix-010",
        redactedPatch: "--- a/src/auth.ts\n+++ b/src/auth.ts\n@@@ REDACTED @@@\n+  sanitize(input);\n@@@ REDACTED @@@",
        locCount: 5,
        priceCents: 5,
        currency: "usd",
      });

      const res = await app.request("/api/v1/fix/preview", {
        method: "POST",
        body: JSON.stringify({ findingId: "finding-010" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.redactedPatch).toContain("REDACTED");
      expect(body.locCount).toBe(5);
      expect(body.currency).toBe("usd");
    });

    it("returns correct fixId in preview", async () => {
      vi.mocked(getFixPreview).mockResolvedValue({
        findingId: "finding-abc",
        fixId: "fix-abc",
        redactedPatch: "redacted",
        locCount: 1,
        priceCents: 1,
        currency: "usd",
      });

      const res = await app.request("/api/v1/fix/preview", {
        method: "POST",
        body: JSON.stringify({ findingId: "finding-abc" }),
        headers: { "Content-Type": "application/json" },
      });

      const body = await res.json();
      expect(body.fixId).toBe("fix-abc");
      expect(body.findingId).toBe("finding-abc");
    });

    it("rejects empty string findingId with 400", async () => {
      const res = await app.request("/api/v1/fix/preview", {
        method: "POST",
        body: JSON.stringify({ findingId: "" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/v1/fix/purchase (extended)", () => {
    it("returns paymentId and status for stripe purchase", async () => {
      vi.mocked(purchaseFix).mockResolvedValue({
        paymentId: "pay-100",
        fixId: "fix-100",
        amountCents: 200,
        currency: "usd",
        method: "stripe",
        status: "pending",
      });

      const res = await app.request("/api/v1/fix/purchase", {
        method: "POST",
        body: JSON.stringify({ fixId: "fix-100", paymentMethod: "stripe" }),
        headers: { "Content-Type": "application/json" },
      });

      const body = await res.json();
      expect(body.status).toBe("pending");
      expect(body.amountCents).toBe(200);
      expect(body.currency).toBe("usd");
    });

    it("rejects non-string fixId (number) with 400", async () => {
      const res = await app.request("/api/v1/fix/purchase", {
        method: "POST",
        body: JSON.stringify({ fixId: 999, paymentMethod: "stripe" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("fixId is required");
    });

    it("rejects empty string fixId with 400", async () => {
      const res = await app.request("/api/v1/fix/purchase", {
        method: "POST",
        body: JSON.stringify({ fixId: "", paymentMethod: "stripe" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });

    it("rejects null paymentMethod with 400", async () => {
      const res = await app.request("/api/v1/fix/purchase", {
        method: "POST",
        body: JSON.stringify({ fixId: "fix-001", paymentMethod: null }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("paymentMethod must be 'stripe' or 'crypto'");
    });
  });

  describe("POST /api/v1/fix/checkout", () => {
    it("returns checkout URL for valid request", async () => {
      const { createCheckoutSession } = await import("@clawsec/payment");
      vi.mocked(createCheckoutSession).mockResolvedValue(
        "https://checkout.stripe.com/session/test_abc",
      );

      const res = await app.request("/api/v1/fix/checkout", {
        method: "POST",
        body: JSON.stringify({ fixId: "fix-checkout-1", priceCents: 500 }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.url).toBe("https://checkout.stripe.com/session/test_abc");
    });

    it("rejects missing fixId with 400", async () => {
      const res = await app.request("/api/v1/fix/checkout", {
        method: "POST",
        body: JSON.stringify({ priceCents: 100 }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("fixId is required");
    });

    it("rejects zero priceCents with 400", async () => {
      const res = await app.request("/api/v1/fix/checkout", {
        method: "POST",
        body: JSON.stringify({ fixId: "fix-001", priceCents: 0 }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("priceCents must be a positive number");
    });

    it("rejects negative priceCents with 400", async () => {
      const res = await app.request("/api/v1/fix/checkout", {
        method: "POST",
        body: JSON.stringify({ fixId: "fix-001", priceCents: -10 }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });

    it("rejects missing priceCents with 400", async () => {
      const res = await app.request("/api/v1/fix/checkout", {
        method: "POST",
        body: JSON.stringify({ fixId: "fix-001" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });

    it("returns 500 when checkout session creation fails", async () => {
      const { createCheckoutSession } = await import("@clawsec/payment");
      vi.mocked(createCheckoutSession).mockResolvedValue(null);

      const res = await app.request("/api/v1/fix/checkout", {
        method: "POST",
        body: JSON.stringify({ fixId: "fix-err", priceCents: 100 }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(500);
      const body = await res.json();
      expect(body.error).toBe("Failed to create checkout session");
    });

    it("returns 500 when checkout session throws error", async () => {
      const { createCheckoutSession } = await import("@clawsec/payment");
      vi.mocked(createCheckoutSession).mockRejectedValue(
        new Error("Stripe API down"),
      );

      const res = await app.request("/api/v1/fix/checkout", {
        method: "POST",
        body: JSON.stringify({ fixId: "fix-err2", priceCents: 200 }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(500);
      const body = await res.json();
      expect(body.error).toBe("Failed to create checkout session");
    });

    it("rejects string priceCents with 400", async () => {
      const res = await app.request("/api/v1/fix/checkout", {
        method: "POST",
        body: JSON.stringify({ fixId: "fix-001", priceCents: "abc" }),
        headers: { "Content-Type": "application/json" },
      });

      expect(res.status).toBe(400);
    });
  });

  describe("GET /api/v1/fix/:id/patch (extended)", () => {
    it("calls getFixPatch with the correct URL parameter", async () => {
      vi.mocked(getFixPatch).mockResolvedValue({
        patch: "diff content",
      });

      await app.request("/api/v1/fix/my-special-fix-id/patch");

      expect(vi.mocked(getFixPatch)).toHaveBeenCalledWith("my-special-fix-id");
    });

    it("returns patch content in response body", async () => {
      const patchContent = "--- a/file.ts\n+++ b/file.ts\n@@ -1,3 +1,4 @@\n+const safe = sanitize(input);";
      vi.mocked(getFixPatch).mockResolvedValue({
        patch: patchContent,
      });

      const res = await app.request("/api/v1/fix/fix-patch-1/patch");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.patch).toBe(patchContent);
    });
  });
});
