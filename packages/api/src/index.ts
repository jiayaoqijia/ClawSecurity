import { Hono } from "hono";
import { cors } from "hono/cors";
import { serve } from "@hono/node-server";
import type { Server } from "node:http";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { health } from "./routes/health.js";
import { scan } from "./routes/scan.js";
import { fix } from "./routes/fix.js";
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

// Start server
const port = parseInt(process.env["PORT"] ?? "3001", 10);

const server = serve({ fetch: app.fetch, port }, () => {
  console.log(`ClawSecurity API listening on port ${port}`);
});

// Attach WebSocket server to the HTTP server for live scan streaming
attachWebSocketServer(server as Server);

export { app };
