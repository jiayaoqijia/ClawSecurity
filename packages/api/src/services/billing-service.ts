import { eq, sql, and, gte } from "drizzle-orm";
import type { SubscriptionSummary } from "@clawsec/shared";
import { db } from "../db/index.js";
import { payments, fixes } from "../db/schema.js";

export interface BillingStats {
  totalSpent: number;
  totalLoc: number;
  paymentCount: number;
  averageRate: number;
  subscription?: SubscriptionSummary;
}

export interface BillingHistoryItem {
  id: string;
  fixId: string;
  amount: number;
  method: string;
  status: string;
  createdAt: string;
}

export interface BillingHistoryOpts {
  days?: number;
  method?: string;
}

export async function getBillingStats(
  subscription?: SubscriptionSummary,
): Promise<BillingStats> {
  const [row] = await db
    .select({
      totalCents: sql<number>`coalesce(sum(${payments.amountCents}), 0)::int`,
      totalLoc: sql<number>`coalesce(sum(${fixes.locCount}), 0)::int`,
      paymentCount: sql<number>`count(${payments.id})::int`,
    })
    .from(payments)
    .leftJoin(fixes, eq(payments.fixId, fixes.id))
    .where(eq(payments.status, "completed"));

  const totalSpent = (row?.totalCents ?? 0) / 100;
  const totalLoc = row?.totalLoc ?? 0;
  const paymentCount = row?.paymentCount ?? 0;
  const averageRate = totalLoc > 0 ? totalSpent / totalLoc : 0.01;

  return { totalSpent, totalLoc, paymentCount, averageRate, subscription };
}

export async function getBillingHistory(
  opts: BillingHistoryOpts = {},
): Promise<BillingHistoryItem[]> {
  const conditions = [];

  if (opts.days) {
    const since = new Date();
    since.setDate(since.getDate() - opts.days);
    conditions.push(gte(payments.createdAt, since));
  }

  if (opts.method) {
    conditions.push(eq(payments.method, opts.method));
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select({
      id: payments.id,
      fixId: payments.fixId,
      amountCents: payments.amountCents,
      method: payments.method,
      status: payments.status,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .where(where)
    .orderBy(sql`${payments.createdAt} desc`);

  return rows.map((r) => ({
    id: r.id,
    fixId: r.fixId,
    amount: (r.amountCents ?? 0) / 100,
    method: r.method ?? "stripe",
    status: r.status,
    createdAt: r.createdAt?.toISOString() ?? "",
  }));
}
