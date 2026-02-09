import { db } from "../db/index.js";
import { auditLogs } from "../db/schema.js";

export type AuditAction =
  | "scan.created"
  | "scan.viewed"
  | "fix.previewed"
  | "fix.purchased"
  | "fix.downloaded"
  | "auth.login"
  | "auth.register"
  | "auth.api_key_created";

export interface AuditLogInput {
  userId?: string | null;
  action: AuditAction;
  resource: string;
  resourceId?: string | null;
  details?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Log an audit action. Fire-and-forget -- does not block the caller.
 * Errors are logged to stderr but never thrown.
 */
export function logAuditAction(input: AuditLogInput): void {
  db.insert(auditLogs)
    .values({
      userId: input.userId ?? null,
      action: input.action,
      resource: input.resource,
      resourceId: input.resourceId ?? null,
      details: input.details ?? null,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    })
    .then(() => {
      // intentionally empty -- fire-and-forget
    })
    .catch((err: unknown) => {
      console.error("Failed to write audit log:", err);
    });
}
