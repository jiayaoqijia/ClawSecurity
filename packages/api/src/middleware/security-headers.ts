import type { MiddlewareHandler } from "hono";

export interface SecurityHeadersOptions {
  /** Override Content-Security-Policy. Default: "default-src 'self'" */
  csp?: string;
  /** Override HSTS max-age in seconds. Default: 31536000 (1 year) */
  hstsMaxAge?: number;
  /** Include subdomains in HSTS. Default: true */
  hstsIncludeSubDomains?: boolean;
  /** Override Referrer-Policy. Default: "strict-origin-when-cross-origin" */
  referrerPolicy?: string;
  /** Override Permissions-Policy. Default: "camera=(), microphone=(), geolocation=()" */
  permissionsPolicy?: string;
}

export function securityHeaders(opts?: SecurityHeadersOptions): MiddlewareHandler {
  const csp = opts?.csp ?? process.env["CSP_POLICY"] ?? "default-src 'self'";
  const hstsMaxAge = opts?.hstsMaxAge ?? 31536000;
  const includeSubDomains = opts?.hstsIncludeSubDomains ?? true;
  const referrerPolicy = opts?.referrerPolicy ?? "strict-origin-when-cross-origin";
  const permissionsPolicy =
    opts?.permissionsPolicy ?? "camera=(), microphone=(), geolocation=()";

  const hsts = `max-age=${hstsMaxAge}${includeSubDomains ? "; includeSubDomains" : ""}`;

  return async (c, next) => {
    await next();

    c.header("Content-Security-Policy", csp);
    c.header("X-Content-Type-Options", "nosniff");
    c.header("X-Frame-Options", "DENY");
    c.header("Strict-Transport-Security", hsts);
    c.header("X-XSS-Protection", "0");
    c.header("Referrer-Policy", referrerPolicy);
    c.header("Permissions-Policy", permissionsPolicy);
  };
}
