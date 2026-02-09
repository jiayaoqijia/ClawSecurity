import { eq, sql, and } from "drizzle-orm";
import type {
  SyncFinding,
  AgentActivityEntry,
  SyncResponse,
  SyncStatus,
  RuleVersion,
} from "@clawsec/shared";
import { db } from "../db/index.js";
import { findings, agentActivityLog, ruleVersions } from "../db/schema.js";

/**
 * Sync findings from the desktop agent, deduplicating by fingerprint.
 * Returns counts of accepted/rejected items.
 */
export async function syncFindings(
  scanId: string,
  items: SyncFinding[],
): Promise<SyncResponse> {
  let accepted = 0;
  let rejected = 0;
  const errors: string[] = [];

  for (const item of items) {
    if (!item.fingerprint) {
      rejected++;
      errors.push(`Finding missing fingerprint: ${item.ruleId ?? "unknown"}`);
      continue;
    }

    // Check for duplicates by fingerprint
    const [existing] = await db
      .select({ id: findings.id })
      .from(findings)
      .where(eq(findings.fingerprint, item.fingerprint))
      .limit(1);

    if (existing) {
      rejected++;
      continue;
    }

    await db.insert(findings).values({
      scanId,
      engine: item.engine,
      ruleId: item.ruleId,
      severity: item.severity,
      filePath: item.filePath,
      lineNumber: item.lineNumber,
      title: item.title,
      description: item.description,
      owaspCategory: item.owaspCategory ?? null,
      cweId: item.cweId ?? null,
      source: item.source,
      fingerprint: item.fingerprint,
    });
    accepted++;
  }

  return { accepted, rejected, errors };
}

/**
 * Sync agent activity entries from the desktop agent.
 */
export async function syncActivity(
  userId: string,
  entries: AgentActivityEntry[],
): Promise<SyncResponse> {
  let accepted = 0;
  const errors: string[] = [];

  for (const entry of entries) {
    try {
      await db.insert(agentActivityLog).values({
        userId,
        timestamp: new Date(entry.timestamp),
        agentName: entry.agentName,
        pid: entry.pid,
        action: entry.action,
        target: entry.target,
        riskScore: entry.riskScore,
        blocked: entry.blocked,
        syncedFromDesktop: true,
      });
      accepted++;
    } catch (err) {
      errors.push(
        `Failed to insert activity ${entry.id}: ${err instanceof Error ? err.message : "unknown"}`,
      );
    }
  }

  return { accepted, rejected: entries.length - accepted, errors };
}

/**
 * Get the sync status for a given user: last sync time and pending counts.
 */
export async function getSyncStatus(userId: string): Promise<SyncStatus> {
  const [lastActivity] = await db
    .select({ timestamp: agentActivityLog.timestamp })
    .from(agentActivityLog)
    .where(
      and(
        eq(agentActivityLog.userId, userId),
        eq(agentActivityLog.syncedFromDesktop, true),
      ),
    )
    .orderBy(sql`${agentActivityLog.timestamp} DESC`)
    .limit(1);

  const [findingCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(findings)
    .where(sql`${findings.source} != 'cloud'`);

  const [activityCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(agentActivityLog)
    .where(eq(agentActivityLog.userId, userId));

  return {
    lastSyncAt: lastActivity?.timestamp?.toISOString() ?? null,
    pendingFindings: findingCount?.count ?? 0,
    pendingActivities: activityCount?.count ?? 0,
  };
}

/**
 * Get latest rule versions for syncing to desktop agent.
 */
export async function getLatestRules(): Promise<RuleVersion[]> {
  const rows = await db
    .select()
    .from(ruleVersions)
    .orderBy(sql`${ruleVersions.updatedAt} DESC`);

  return rows.map((r) => ({
    ruleId: r.ruleId,
    version: r.version,
    content: r.content,
    updatedAt: r.updatedAt?.toISOString() ?? "",
  }));
}
