import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

// Mock the billing service
vi.mock("../services/billing-service.js", () => ({
  getBillingStats: vi.fn(),
  getBillingHistory: vi.fn(),
}));

const { getBillingStats, getBillingHistory } = await import(
  "../services/billing-service.js"
);
const { billing } = await import("./billing.js");

function buildApp() {
  const app = new Hono();
  app.route("/api/v1/billing", billing);
  return app;
}

describe("billing routes", () => {
  const app = buildApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/v1/billing", () => {
    it("returns billing stats", async () => {
      vi.mocked(getBillingStats).mockResolvedValue({
        totalSpent: 1.44,
        totalLoc: 144,
        paymentCount: 12,
        averageRate: 0.01,
      });

      const res = await app.request("/api/v1/billing");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.totalSpent).toBe(1.44);
      expect(body.totalLoc).toBe(144);
      expect(body.paymentCount).toBe(12);
      expect(body.averageRate).toBe(0.01);
      expect(vi.mocked(getBillingStats)).toHaveBeenCalledOnce();
    });

    it("returns zero stats when no payments exist", async () => {
      vi.mocked(getBillingStats).mockResolvedValue({
        totalSpent: 0,
        totalLoc: 0,
        paymentCount: 0,
        averageRate: 0.01,
      });

      const res = await app.request("/api/v1/billing");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.totalSpent).toBe(0);
      expect(body.paymentCount).toBe(0);
    });
  });

  describe("GET /api/v1/billing/history", () => {
    const mockHistory = [
      {
        id: "p1",
        fixId: "fix-001",
        amount: 0.08,
        method: "stripe",
        status: "completed",
        createdAt: "2026-02-09T00:00:00.000Z",
      },
      {
        id: "p2",
        fixId: "fix-002",
        amount: 0.12,
        method: "crypto",
        status: "completed",
        createdAt: "2026-02-08T00:00:00.000Z",
      },
    ];

    it("returns payment history array", async () => {
      vi.mocked(getBillingHistory).mockResolvedValue(mockHistory);

      const res = await app.request("/api/v1/billing/history");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(2);
      expect(body[0].id).toBe("p1");
      expect(body[1].method).toBe("crypto");
      expect(vi.mocked(getBillingHistory)).toHaveBeenCalledWith({
        days: undefined,
        method: undefined,
      });
    });

    it("passes days filter parameter", async () => {
      vi.mocked(getBillingHistory).mockResolvedValue([mockHistory[0]!]);

      const res = await app.request("/api/v1/billing/history?days=7");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(1);
      expect(vi.mocked(getBillingHistory)).toHaveBeenCalledWith({
        days: 7,
        method: undefined,
      });
    });

    it("passes method filter parameter", async () => {
      vi.mocked(getBillingHistory).mockResolvedValue([mockHistory[1]!]);

      const res = await app.request("/api/v1/billing/history?method=crypto");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toHaveLength(1);
      expect(body[0].method).toBe("crypto");
      expect(vi.mocked(getBillingHistory)).toHaveBeenCalledWith({
        days: undefined,
        method: "crypto",
      });
    });

    it("combines days and method filters", async () => {
      vi.mocked(getBillingHistory).mockResolvedValue(mockHistory);

      const res = await app.request(
        "/api/v1/billing/history?days=30&method=stripe",
      );

      expect(res.status).toBe(200);
      expect(vi.mocked(getBillingHistory)).toHaveBeenCalledWith({
        days: 30,
        method: "stripe",
      });
    });

    it("rejects invalid days parameter with 400", async () => {
      const res = await app.request("/api/v1/billing/history?days=abc");

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("days must be a positive integer");
    });

    it("rejects negative days parameter with 400", async () => {
      const res = await app.request("/api/v1/billing/history?days=-5");

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("days must be a positive integer");
    });

    it("rejects invalid method parameter with 400", async () => {
      const res = await app.request("/api/v1/billing/history?method=paypal");

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("method must be 'stripe' or 'crypto'");
    });

    it("returns empty array when no matching payments", async () => {
      vi.mocked(getBillingHistory).mockResolvedValue([]);

      const res = await app.request("/api/v1/billing/history?days=7");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual([]);
    });
  });
});
