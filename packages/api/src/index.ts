import { Hono } from "hono";
import { serve } from "@hono/node-server";
import type { Server } from "node:http";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { health, healthz } from "./routes/health.js";
import { scan } from "./routes/scan.js";
import { fix } from "./routes/fix.js";
import { billing } from "./routes/billing.js";
import { webhooks } from "./routes/webhooks.js";
import { workers } from "./routes/workers.js";
import { pool } from "./routes/pool.js";
import { auth } from "./routes/auth.js";
import { github } from "./routes/github.js";
import { notifications } from "./routes/notifications.js";
import { rules } from "./routes/rules.js";
import { schedules } from "./routes/schedules.js";
import { sync } from "./routes/sync.js";
import { subscription, plans } from "./routes/subscription.js";
import { demo } from "./routes/demo.js";
import { alertRoutes } from "./routes/alerts.js";
import { policyRoutes } from "./routes/policy.js";
import { dynamicScanRoutes } from "./routes/dynamic-scan.js";
import { toolCallRoutes } from "./routes/tool-calls.js";
import { mcpServerRoutes } from "./routes/mcp-servers.js";
import { advisoryRoutes } from "./routes/advisory.js";
import { attachWebSocketServer } from "./ws/stream.js";
import { requestIdMiddleware } from "./middleware/request-id.js";
import { logger } from "./observability/logger.js";
import { metricsMiddleware, metricsHandler } from "./observability/metrics.js";
import { optionalAuth, requireAuth } from "./middleware/auth.js";
import { corsMiddleware } from "./middleware/cors.js";
import { securityHeaders } from "./middleware/security-headers.js";
import { rateLimiter } from "./middleware/rate-limiter.js";
import { setupGracefulShutdown } from "./shutdown.js";
import { runMigrations } from "./db/migrate.js";

// Run DB migrations before starting the server
await runMigrations();

const app = new Hono();

// Middleware
app.use("*", requestIdMiddleware);
app.use("*", securityHeaders());
app.use("*", metricsMiddleware);
app.use("*", corsMiddleware());
app.use("*", optionalAuth);

// Rate limiting on auth routes
app.use("/api/v1/auth/login", rateLimiter({ windowMs: 60_000, maxRequests: 10 }));
app.use("/api/v1/auth/register", rateLimiter({ windowMs: 60_000, maxRequests: 5 }));

// Require auth on protected endpoints
app.use("/api/v1/scan", async (c, next) => {
  if (c.req.method === "POST") return requireAuth(c, next);
  return next();
});
app.use("/api/v1/fix/*", requireAuth);
app.use("/api/v1/billing/*", requireAuth);
app.use("/api/v1/sync/*", requireAuth);
app.use("/api/v1/subscription/*", requireAuth);
app.use("/api/v1/alerts/*", requireAuth);
app.use("/api/v1/dynamic/*", requireAuth);
app.use("/api/v1/policies/*", requireAuth);
app.use("/api/v1/tools/*", requireAuth);
app.use("/api/v1/mcp/*", requireAuth);

// Global error handler
app.onError((err, c) => {
  logger.error({ err }, "Unhandled error");
  const statusCode = ("status" in err && typeof err.status === "number" ? err.status : 500) as ContentfulStatusCode;
  return c.json({ error: err.message, status: statusCode }, statusCode);
});

// Metrics endpoint
app.get("/metrics", metricsHandler);

// Mount routes
app.route("/health", health);
app.route("/healthz", healthz);
app.route("/api/v1/auth", auth);
app.route("/api/v1/scan", scan);
app.route("/api/v1/fix", fix);
app.route("/api/v1/billing", billing);
app.route("/api/v1/webhooks", webhooks);
app.route("/api/v1/workers", workers);
app.route("/api/v1/pool", pool);
app.route("/api/v1/github", github);
app.route("/api/v1/notifications", notifications);
app.route("/api/v1/rules", rules);
app.route("/api/v1/schedules", schedules);
app.route("/api/v1/sync", sync);
app.route("/api/v1/subscription", subscription);
app.route("/api/v1/plans", plans);
app.route("/api/v1/alerts", alertRoutes);
app.route("/api/v1/policies", policyRoutes);
app.route("/api/v1/dynamic", dynamicScanRoutes);
app.route("/api/v1/tools", toolCallRoutes);
app.route("/api/v1/mcp", mcpServerRoutes);
app.route("/api/v1/advisories", advisoryRoutes);
app.route("/api/v1/demo", demo);

// Start server
const port = parseInt(process.env["PORT"] ?? "3001", 10);

const server = serve({ fetch: app.fetch, port }, () => {
  logger.info({ port }, "ClawSecurity API listening");
});

// Attach WebSocket server to the HTTP server for live scan streaming
attachWebSocketServer(server as Server);

// Graceful shutdown on SIGTERM/SIGINT
setupGracefulShutdown(server as Server);

// Optionally start BullMQ -> Temporal bridge workers alongside the API
if (process.env["ENABLE_WORKERS"] === "true") {
  import("./queue/temporal-bridge.js")
    .then(({ startBridgeWorkers }) => startBridgeWorkers())
    .catch((err) => {
      logger.error({ err }, "Failed to start bridge workers");
    });
}

export { app };
