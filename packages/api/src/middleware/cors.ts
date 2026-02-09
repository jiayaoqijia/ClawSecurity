import { cors } from "hono/cors";
import type { MiddlewareHandler } from "hono";

/**
 * CORS middleware configured from ALLOWED_ORIGINS env var.
 * Falls back to http://localhost:3000 in development.
 */
export function corsMiddleware(): MiddlewareHandler {
  const originsEnv = process.env["ALLOWED_ORIGINS"];
  const allowedOrigins = originsEnv
    ? originsEnv.split(",").map((o) => o.trim()).filter(Boolean)
    : ["http://localhost:3000"];

  return cors({
    origin: allowedOrigins,
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "X-API-Key"],
    exposeHeaders: ["X-RateLimit-Limit", "X-RateLimit-Remaining", "Retry-After"],
    maxAge: 86400,
    credentials: true,
  });
}
