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

// Mock logger (added by observability-dev)
vi.mock("../observability/logger.js", () => ({
  createChildLogger: vi.fn().mockReturnValue({
    info: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn(),
  }),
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

    it("returns 402 when payment is incomplete", async () => {
      vi.mocked(getFixPatch).mockResolvedValue({
        error: "Payment required" as const,
      });

      const res = await app.request("/api/v1/fix/fix-001/patch");

      expect(res.status).toBe(402);
      const body = await res.json();
      expect(body.error).toBe("Payment required");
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
});
