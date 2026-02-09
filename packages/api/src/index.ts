import { Hono } from "hono";
import { cors } from "hono/cors";
import { serve } from "@hono/node-server";
import type { Server } from "node:http";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { health } from "./routes/health.js";
import { scan } from "./routes/scan.js";
import { fix } from "./routes/fix.js";
import { billing } from "./routes/billing.js";
import { webhooks } from "./routes/webhooks.js";
import { workers } from "./routes/workers.js";
import { pool } from "./routes/pool.js";
import { attachWebSocketServer } from "./ws/stream.js";

const app = new Hono();

// Middleware
app.use("*", cors());

// Global error handler
app.onError((err, c) => {
  console.error("Unhandled error:", err);
  const statusCode = ("status" in err && typeof err.status === "number" ? err.status : 500) as ContentfulStatusCode;
  return c.json({ error: err.message, status: statusCode }, statusCode);
});

// Mount routes
app.route("/health", health);
app.route("/api/v1/scan", scan);
app.route("/api/v1/fix", fix);
app.route("/api/v1/billing", billing);
app.route("/api/v1/webhooks", webhooks);
app.route("/api/v1/workers", workers);
app.route("/api/v1/pool", pool);

// Start server
const port = parseInt(process.env["PORT"] ?? "3001", 10);

const server = serve({ fetch: app.fetch, port }, () => {
  console.log(`ClawSecurity API listening on port ${port}`);
});

// Attach WebSocket server to the HTTP server for live scan streaming
attachWebSocketServer(server as Server);

// Optionally start BullMQ -> Temporal bridge workers alongside the API
if (process.env["ENABLE_WORKERS"] === "true") {
  import("./queue/temporal-bridge.js")
    .then(({ startBridgeWorkers }) => startBridgeWorkers())
    .catch((err) => {
      console.error("Failed to start bridge workers:", err);
    });
}

export { app };
