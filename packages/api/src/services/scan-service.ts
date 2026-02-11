import { eq, sql, desc } from "drizzle-orm";
import type { ScanResponse } from "@clawsec/shared";
import { db } from "../db/index.js";
import { scans, findings } from "../db/schema.js";
import { enqueueScan } from "../queue/scan-queue.js";

export async function listScans(): Promise<ScanResponse[]> {
  const rows = await db
    .select()
    .from(scans)
    .orderBy(desc(scans.createdAt))
    .limit(100);

  const results: ScanResponse[] = [];
  for (const scan of rows) {
    const [countRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(findings)
      .where(eq(findings.scanId, scan.id));

    results.push({
      id: scan.id,
      repoUrl: scan.repoUrl,
      status: scan.status,
      findingsCount: countRow?.count ?? 0,
      createdAt: scan.createdAt?.toISOString() ?? "",
    });
  }

  return results;
}

export async function createScan(repoUrl: string) {
  const [scan] = await db
    .insert(scans)
    .values({ repoUrl, status: "queued" })
    .returning();

  if (!scan) throw new Error("Failed to create scan");

  await enqueueScan(scan.id, repoUrl);

  return { id: scan.id, status: scan.status, repoUrl: scan.repoUrl };
}

export async function getScan(id: string): Promise<ScanResponse | null> {
  const [scan] = await db.select().from(scans).where(eq(scans.id, id));
  if (!scan) return null;

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(findings)
    .where(eq(findings.scanId, id));

  return {
    id: scan.id,
    repoUrl: scan.repoUrl,
    status: scan.status,
    findingsCount: countRow?.count ?? 0,
    createdAt: scan.createdAt?.toISOString() ?? "",
  };
}

const validSeverities = ["critical", "high", "medium", "low"];

export async function getScanFindings(
  scanId: string,
  opts: { severity?: string; limit?: number; offset?: number },
) {
  if (opts.severity && !validSeverities.includes(opts.severity)) {
    throw new Error("Invalid severity level");
  }

  const limit = opts.limit ?? 50;
  const offset = opts.offset ?? 0;

  const rows = await db
    .select()
    .from(findings)
    .where(
      opts.severity
        ? sql`${findings.scanId} = ${scanId} AND ${findings.severity} = ${opts.severity}`
        : eq(findings.scanId, scanId),
    )
    .limit(limit)
    .offset(offset);

  return rows;
}
