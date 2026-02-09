import { Counter, Histogram, Gauge, Registry } from "prom-client";
import type { Context, Next } from "hono";

export const registry = new Registry();

registry.setDefaultLabels({ service: "clawsec-api" });

export const httpRequestsTotal = new Counter({
  name: "http_requests_total",
  help: "Total number of HTTP requests",
  labelNames: ["method", "path", "status"] as const,
  registers: [registry],
});

export const httpRequestDuration = new Histogram({
  name: "http_request_duration_seconds",
  help: "HTTP request duration in seconds",
  labelNames: ["method", "path", "status"] as const,
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [registry],
});

export const scanJobsTotal = new Counter({
  name: "scan_jobs_total",
  help: "Total number of scan jobs",
  labelNames: ["status"] as const,
  registers: [registry],
});

export const fixJobsTotal = new Counter({
  name: "fix_jobs_total",
  help: "Total number of fix jobs",
  labelNames: ["status"] as const,
  registers: [registry],
});

export const workerPoolSize = new Gauge({
  name: "worker_pool_size",
  help: "Current number of workers in the pool",
  registers: [registry],
});

export const queueDepth = new Gauge({
  name: "queue_depth",
  help: "Current depth of the job queue",
  registers: [registry],
});

/** Normalize route paths to prevent high-cardinality labels (e.g. collapse IDs). */
function normalizePath(path: string): string {
  return path.replace(
    /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
    "/:id",
  );
}

export async function metricsMiddleware(c: Context, next: Next): Promise<void> {
  const start = process.hrtime.bigint();
  await next();
  const durationNs = process.hrtime.bigint() - start;
  const durationSeconds = Number(durationNs) / 1e9;
  const path = normalizePath(new URL(c.req.url).pathname);
  const method = c.req.method;
  const status = String(c.res.status);

  httpRequestsTotal.inc({ method, path, status });
  httpRequestDuration.observe({ method, path, status }, durationSeconds);
}

export async function metricsHandler(c: Context): Promise<Response> {
  const metrics = await registry.metrics();
  return c.text(metrics, 200, {
    "Content-Type": registry.contentType,
  });
}
