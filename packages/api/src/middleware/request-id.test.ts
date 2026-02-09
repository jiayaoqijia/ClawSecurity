import { describe, it, expect } from "vitest";
import { Hono } from "hono";
import { requestIdMiddleware } from "./request-id.js";

describe("requestIdMiddleware", () => {
  it("adds X-Request-Id header to response", async () => {
    const app = new Hono();
    app.use("*", requestIdMiddleware);
    app.get("/test", (c) => c.json({ ok: true }));

    const res = await app.request("/test");
    expect(res.status).toBe(200);
    const requestId = res.headers.get("X-Request-Id");
    expect(requestId).toBeDefined();
    expect(requestId).not.toBe("");
  });

  it("generates valid UUID format", async () => {
    const app = new Hono();
    app.use("*", requestIdMiddleware);
    app.get("/test", (c) => c.json({ ok: true }));

    const res = await app.request("/test");
    const requestId = res.headers.get("X-Request-Id");
    expect(requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  it("generates unique IDs per request", async () => {
    const app = new Hono();
    app.use("*", requestIdMiddleware);
    app.get("/test", (c) => c.json({ ok: true }));

    const res1 = await app.request("/test");
    const res2 = await app.request("/test");
    const id1 = res1.headers.get("X-Request-Id");
    const id2 = res2.headers.get("X-Request-Id");
    expect(id1).not.toBe(id2);
  });

  it("sets requestId in context", async () => {
    const app = new Hono<{ Variables: { requestId: string } }>();
    app.use("*", requestIdMiddleware);
    app.get("/test", (c) => {
      const id = c.get("requestId");
      return c.json({ requestId: id });
    });

    const res = await app.request("/test");
    const body = await res.json();
    expect(body.requestId).toBeDefined();
    expect(body.requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  it("response header matches context value", async () => {
    const app = new Hono<{ Variables: { requestId: string } }>();
    app.use("*", requestIdMiddleware);
    app.get("/test", (c) => {
      return c.json({ requestId: c.get("requestId") });
    });

    const res = await app.request("/test");
    const header = res.headers.get("X-Request-Id");
    const body = await res.json();
    expect(header).toBe(body.requestId);
  });
});
