import crypto from "node:crypto";
import { eq, desc, and } from "drizzle-orm";
import type {
  Advisory,
  AdvisorySeverity,
  AdvisoryType,
  AdvisorySource,
  AdvisoryFeedEntry,
  NvdApiResponse,
} from "@clawsec/shared";
import { db } from "../db/index.js";
import { advisories } from "../db/schema.js";

const NVD_API_BASE = "https://services.nvd.nist.gov/rest/json/cves/2.0";

const NVD_KEYWORDS = [
  "openclaw",
  "clawdbot",
  "moltbot",
  "prompt injection",
  "agent security",
];

function toAdvisory(row: typeof advisories.$inferSelect): Advisory {
  return {
    id: row.id,
    severity: row.severity as AdvisorySeverity,
    type: row.type as AdvisoryType,
    title: row.title,
    description: row.description,
    cvssScore: row.cvssScore ?? null,
    nvdUrl: row.nvdUrl ?? null,
    affectedSkills: (row.affectedSkills as string[]) ?? [],
    action: row.action,
    source: row.source as AdvisorySource,
    createdAt: row.createdAt?.toISOString() ?? "",
    updatedAt: row.updatedAt?.toISOString() ?? "",
  };
}

function toFeedEntry(advisory: Advisory): AdvisoryFeedEntry {
  return {
    id: advisory.id,
    severity: advisory.severity,
    type: advisory.type,
    title: advisory.title,
    cvss_score: advisory.cvssScore,
    nvd_url: advisory.nvdUrl,
    action: advisory.action,
  };
}

function mapNvdSeverity(baseSeverity: string): AdvisorySeverity {
  const s = baseSeverity.toLowerCase();
  if (s === "critical") return "critical";
  if (s === "high") return "high";
  if (s === "medium") return "medium";
  return "low";
}

function generateClawId(): string {
  const year = new Date().getFullYear();
  const seq = crypto.randomUUID().slice(0, 8).toUpperCase();
  return `CLAW-${year}-${seq}`;
}

export interface AdvisoryFilters {
  severity?: AdvisorySeverity;
  type?: AdvisoryType;
  limit?: number;
  offset?: number;
}

export async function getAdvisories(
  filters?: AdvisoryFilters,
): Promise<{ advisories: Advisory[]; total: number }> {
  const conditions = [];
  if (filters?.severity) conditions.push(eq(advisories.severity, filters.severity));
  if (filters?.type) conditions.push(eq(advisories.type, filters.type));

  const where = conditions.length === 0
    ? undefined
    : conditions.length === 1
      ? conditions[0]!
      : and(...conditions)!;

  const limit = filters?.limit ?? 50;
  const offset = filters?.offset ?? 0;

  const rows = where
    ? await db
        .select()
        .from(advisories)
        .where(where)
        .orderBy(desc(advisories.createdAt))
        .limit(limit)
        .offset(offset)
    : await db
        .select()
        .from(advisories)
        .orderBy(desc(advisories.createdAt))
        .limit(limit)
        .offset(offset);

  return {
    advisories: rows.map(toAdvisory),
    total: rows.length,
  };
}

export async function getAdvisory(id: string): Promise<Advisory | null> {
  const [row] = await db.select().from(advisories).where(eq(advisories.id, id));
  return row ? toAdvisory(row) : null;
}

export interface CreateAdvisoryInput {
  severity: AdvisorySeverity;
  type: AdvisoryType;
  title: string;
  description: string;
  cvssScore?: number;
  nvdUrl?: string;
  affectedSkills?: string[];
  action: string;
  source?: AdvisorySource;
}

export async function createAdvisory(data: CreateAdvisoryInput): Promise<Advisory> {
  const id = data.nvdUrl ? data.title.match(/CVE-\d{4}-\d+/)?.[0] ?? generateClawId() : generateClawId();

  const [row] = await db
    .insert(advisories)
    .values({
      id,
      severity: data.severity,
      type: data.type,
      title: data.title,
      description: data.description,
      cvssScore: data.cvssScore ?? null,
      nvdUrl: data.nvdUrl ?? null,
      affectedSkills: data.affectedSkills ?? [],
      action: data.action,
      source: data.source ?? "community",
    })
    .returning();

  if (!row) throw new Error("Failed to create advisory");
  return toAdvisory(row);
}

export async function getAdvisoryFeed(): Promise<AdvisoryFeedEntry[]> {
  const rows = await db
    .select()
    .from(advisories)
    .orderBy(desc(advisories.createdAt))
    .limit(100);

  return rows.map(toAdvisory).map(toFeedEntry);
}

export async function pollNvdAdvisories(): Promise<Advisory[]> {
  const created: Advisory[] = [];

  for (const keyword of NVD_KEYWORDS) {
    const url = `${NVD_API_BASE}?keywordSearch=${encodeURIComponent(keyword)}&resultsPerPage=5`;

    let data: NvdApiResponse;
    try {
      const response = await fetch(url);
      if (!response.ok) continue;
      data = (await response.json()) as NvdApiResponse;
    } catch {
      continue;
    }

    for (const item of data.vulnerabilities) {
      const cveId = item.cve.id;

      // Skip if we already have this CVE
      const existing = await getAdvisory(cveId);
      if (existing) continue;

      const enDesc = item.cve.descriptions.find((d) => d.lang === "en");
      const description = enDesc?.value ?? "No description available";

      const cvssMetric = item.cve.metrics?.cvssMetricV31?.[0];
      const cvssScore = cvssMetric?.cvssData.baseScore ?? null;
      const baseSeverity = cvssMetric?.cvssData.baseSeverity ?? "LOW";

      const [row] = await db
        .insert(advisories)
        .values({
          id: cveId,
          severity: mapNvdSeverity(baseSeverity),
          type: "cve" as AdvisoryType,
          title: `${cveId}: ${description.slice(0, 120)}`,
          description,
          cvssScore: cvssScore ? Math.round(cvssScore * 10) : null,
          nvdUrl: `https://nvd.nist.gov/vuln/detail/${cveId}`,
          affectedSkills: [],
          action: "Review and patch affected components",
          source: "nvd" as AdvisorySource,
        })
        .returning();

      if (row) created.push(toAdvisory(row));
    }
  }

  return created;
}

export { toFeedEntry, mapNvdSeverity, generateClawId, NVD_KEYWORDS };
