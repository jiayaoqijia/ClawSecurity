import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock the payment module
vi.mock("@clawsec/payment", () => ({
  handleWebhook: vi.fn(),
}));

// Mock db
vi.mock("../db/index.js", () => ({
  db: {
    update: vi.fn(),
  },
}));

// Mock schema
vi.mock("../db/schema.js", () => ({
  payments: { fixId: "payments.fixId" },
}));

// Mock drizzle-orm
vi.mock("drizzle-orm", () => ({
  eq: vi.fn((...args: unknown[]) => args),
}));

// Mock subscription service
vi.mock("../services/subscription-service.js", () => ({
  handleSubscriptionWebhook: vi.fn().mockResolvedValue(undefined),
}));

const { handleWebhook } = await import("@clawsec/payment");
const { db } = await import("../db/index.js");
const { handleSubscriptionWebhook } = await import(
  "../services/subscription-service.js"
);
const { webhooks } = await import("./webhooks.js");

function buildApp() {
  const app = new Hono();
  app.route("/api/v1/webhooks", webhooks);
  return app;
}

describe("webhooks routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("POST /api/v1/webhooks/stripe", () => {
    it("returns 400 when stripe-signature header is missing", async () => {
      const res = await app.request("/api/v1/webhooks/stripe", {
        method: "POST",
        body: "webhook-body",
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Missing stripe-signature header");
      expect(handleWebhook).not.toHaveBeenCalled();
    });

    it("processes completed checkout payment and updates payment", async () => {
      vi.mocked(handleWebhook).mockReturnValue({
        event: "checkout.session.completed",
        type: "payment",
        fixId: "fix-001",
      });

      const mockSet = vi.fn().mockReturnThis();
      const mockWhere = vi.fn().mockResolvedValue(undefined);
      vi.mocked(db.update).mockReturnValue({
        set: mockSet,
        where: mockWhere,
      } as never);

      const res = await app.request("/api/v1/webhooks/stripe", {
        method: "POST",
        body: "webhook-body",
        headers: { "stripe-signature": "sig_test_123" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.received).toBe(true);
      expect(body.event).toBe("checkout.session.completed");
      expect(handleWebhook).toHaveBeenCalledWith("webhook-body", "sig_test_123");
      expect(db.update).toHaveBeenCalled();
      expect(mockSet).toHaveBeenCalledWith({ status: "completed" });
    });

    it("does not update DB for payment without fixId", async () => {
      vi.mocked(handleWebhook).mockReturnValue({
        event: "checkout.session.completed",
        type: "payment",
      });

      const res = await app.request("/api/v1/webhooks/stripe", {
        method: "POST",
        body: "webhook-body",
        headers: { "stripe-signature": "sig_test_456" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.received).toBe(true);
      expect(db.update).not.toHaveBeenCalled();
    });

    it("does not update DB for ignored events", async () => {
      vi.mocked(handleWebhook).mockReturnValue({
        event: "payment_intent.succeeded",
        type: "ignored",
      });

      const res = await app.request("/api/v1/webhooks/stripe", {
        method: "POST",
        body: "webhook-body",
        headers: { "stripe-signature": "sig_test_789" },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.received).toBe(true);
      expect(body.event).toBe("payment_intent.succeeded");
      expect(db.update).not.toHaveBeenCalled();
    });

    it("routes subscription events to handleSubscriptionWebhook", async () => {
      const webhookResult = {
        event: "customer.subscription.created",
        type: "subscription" as const,
        subscriptionId: "sub_123",
        customerId: "cus_456",
        tier: "pro" as const,
        status: "active" as const,
      };
      vi.mocked(handleWebhook).mockReturnValue(webhookResult);

      const res = await app.request("/api/v1/webhooks/stripe", {
        method: "POST",
        body: "webhook-body",
        headers: { "stripe-signature": "sig_sub_test" },
      });

      expect(res.status).toBe(200);
      expect(handleSubscriptionWebhook).toHaveBeenCalledWith(webhookResult);
      expect(db.update).not.toHaveBeenCalled();
    });

    it("returns 400 when handleWebhook throws (invalid signature)", async () => {
      vi.mocked(handleWebhook).mockImplementation(() => {
        throw new Error("Invalid signature");
      });

      const res = await app.request("/api/v1/webhooks/stripe", {
        method: "POST",
        body: "bad-body",
        headers: { "stripe-signature": "invalid_sig" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Webhook verification failed");
    });

    it("returns 400 when handleWebhook throws generic error", async () => {
      vi.mocked(handleWebhook).mockImplementation(() => {
        throw new Error("STRIPE_WEBHOOK_SECRET environment variable is required");
      });

      const res = await app.request("/api/v1/webhooks/stripe", {
        method: "POST",
        body: "body",
        headers: { "stripe-signature": "sig" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Webhook verification failed");
    });

    it("returns 400 for empty body with valid signature header", async () => {
      vi.mocked(handleWebhook).mockImplementation(() => {
        throw new Error("No webhook payload");
      });

      const res = await app.request("/api/v1/webhooks/stripe", {
        method: "POST",
        body: "",
        headers: { "stripe-signature": "sig_test_empty" },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Webhook verification failed");
    });

    it("returns 400 when handleWebhook throws non-Error object", async () => {
      vi.mocked(handleWebhook).mockImplementation(() => {
        throw "string-error";
      });

      const res = await app.request("/api/v1/webhooks/stripe", {
        method: "POST",
        body: "body",
        headers: { "stripe-signature": "sig_test_nonobj" },
      });

      expect(res.status).toBe(400);
    });

    it("handles DB update failure after successful webhook verification", async () => {
      vi.mocked(handleWebhook).mockReturnValue({
        event: "checkout.session.completed",
        type: "payment",
        fixId: "fix-db-fail",
      });

      const mockSet = vi.fn().mockReturnThis();
      const mockWhere = vi.fn().mockRejectedValue(new Error("DB write error"));
      vi.mocked(db.update).mockReturnValue({
        set: mockSet,
        where: mockWhere,
      } as never);

      const res = await app.request("/api/v1/webhooks/stripe", {
        method: "POST",
        body: "webhook-body",
        headers: { "stripe-signature": "sig_test_db_fail" },
      });

      // The DB error is caught by the same try/catch, returning 400
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Webhook verification failed");
    });

    it("passes raw body text and signature to handleWebhook", async () => {
      vi.mocked(handleWebhook).mockReturnValue({
        event: "checkout.session.completed",
        type: "payment",
      });

      const rawBody = '{"type":"checkout.session.completed","data":{}}';
      await app.request("/api/v1/webhooks/stripe", {
        method: "POST",
        body: rawBody,
        headers: { "stripe-signature": "sig_exact_test" },
      });

      expect(handleWebhook).toHaveBeenCalledWith(rawBody, "sig_exact_test");
    });
  });
});
