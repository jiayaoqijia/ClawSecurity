import { describe, it, expect, beforeEach } from "vitest";
import { Hono } from "hono";
import {
  registry,
  httpRequestsTotal,
  httpRequestDuration,
  scanJobsTotal,
  fixJobsTotal,
  workerPoolSize,
  queueDepth,
  metricsMiddleware,
  metricsHandler,
} from "./metrics.js";

describe("metrics registry", () => {
  beforeEach(async () => {
    registry.resetMetrics();
  });

  it("exports all declared counters and gauges", () => {
    expect(httpRequestsTotal).toBeDefined();
    expect(httpRequestDuration).toBeDefined();
    expect(scanJobsTotal).toBeDefined();
    expect(fixJobsTotal).toBeDefined();
    expect(workerPoolSize).toBeDefined();
    expect(queueDepth).toBeDefined();
  });

  it("http_requests_total counter increments", async () => {
    httpRequestsTotal.inc({ method: "GET", path: "/test", status: "200" });
    const metrics = await registry.metrics();
    expect(metrics).toContain("http_requests_total");
    expect(metrics).toContain('method="GET"');
  });

  it("http_request_duration_seconds histogram observes", async () => {
    httpRequestDuration.observe({ method: "POST", path: "/api", status: "201" }, 0.05);
    const metrics = await registry.metrics();
    expect(metrics).toContain("http_request_duration_seconds");
  });

  it("scan_jobs_total counter increments", async () => {
    scanJobsTotal.inc({ status: "completed" });
    const metrics = await registry.metrics();
    expect(metrics).toContain("scan_jobs_total");
  });

  it("fix_jobs_total counter increments", async () => {
    fixJobsTotal.inc({ status: "failed" });
    const metrics = await registry.metrics();
    expect(metrics).toContain("fix_jobs_total");
  });

  it("worker_pool_size gauge sets", async () => {
    workerPoolSize.set(5);
    const metrics = await registry.metrics();
    expect(metrics).toContain("worker_pool_size");
    expect(metrics).toContain("5");
  });

  it("queue_depth gauge sets and decrements", async () => {
    queueDepth.set(10);
    queueDepth.dec();
    const metrics = await registry.metrics();
    expect(metrics).toContain("queue_depth");
    expect(metrics).toContain("9");
  });
});

describe("metricsMiddleware", () => {
  beforeEach(async () => {
    registry.resetMetrics();
  });

  it("records request count and duration for a route", async () => {
    const app = new Hono();
    app.use("*", metricsMiddleware);
    app.get("/test", (c) => c.json({ ok: true }));

    const res = await app.request("/test");
    expect(res.status).toBe(200);

    const metrics = await registry.metrics();
    expect(metrics).toContain("http_requests_total");
    expect(metrics).toContain('path="/test"');
    expect(metrics).toContain('method="GET"');
    expect(metrics).toContain('status="200"');
    expect(metrics).toContain("http_request_duration_seconds");
  });

  it("normalizes UUID path segments to :id", async () => {
    const app = new Hono();
    app.use("*", metricsMiddleware);
    app.get("/api/v1/scan/:id", (c) => c.json({ id: c.req.param("id") }));

    const res = await app.request("/api/v1/scan/550e8400-e29b-41d4-a716-446655440000");
    expect(res.status).toBe(200);

    const metrics = await registry.metrics();
    expect(metrics).toContain('path="/api/v1/scan/:id"');
  });
});

describe("metricsHandler", () => {
  beforeEach(async () => {
    registry.resetMetrics();
  });

  it("returns prometheus text format", async () => {
    const app = new Hono();
    app.get("/metrics", metricsHandler);

    const res = await app.request("/metrics");
    expect(res.status).toBe(200);
    const contentType = res.headers.get("content-type");
    expect(contentType).toContain("text/plain");
  });

  it("includes default labels", async () => {
    const app = new Hono();
    app.get("/metrics", metricsHandler);

    httpRequestsTotal.inc({ method: "GET", path: "/", status: "200" });
    const res = await app.request("/metrics");
    const body = await res.text();
    expect(body).toContain('service="clawsec-api"');
  });
});
