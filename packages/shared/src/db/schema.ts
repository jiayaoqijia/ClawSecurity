import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const scans = pgTable("scans", {
  id: uuid("id").primaryKey().defaultRandom(),
  repoUrl: text("repo_url").notNull(),
  status: text("status").notNull().default("queued"),
  findingsCount: integer("findings_count").default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const findings = pgTable("findings", {
  id: uuid("id").primaryKey().defaultRandom(),
  scanId: uuid("scan_id")
    .notNull()
    .references(() => scans.id),
  engine: text("engine"),
  ruleId: text("rule_id"),
  severity: text("severity"),
  filePath: text("file_path"),
  lineNumber: integer("line_number"),
  title: text("title"),
  description: text("description"),
  owaspCategory: text("owasp_category"),
  cweId: text("cwe_id"),
  fixAvailable: boolean("fix_available").default(false),
  estimatedLoc: integer("estimated_loc").default(0),
});

export const fixes = pgTable("fixes", {
  id: uuid("id").primaryKey().defaultRandom(),
  findingId: uuid("finding_id")
    .notNull()
    .references(() => findings.id),
  patchContent: text("patch_content"),
  locCount: integer("loc_count"),
  priceCents: integer("price_cents"),
  status: text("status").notNull().default("pending"),
  verificationResult: jsonb("verification_result"),
});

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  fixId: uuid("fix_id")
    .notNull()
    .references(() => fixes.id),
  method: text("method"),
  amountCents: integer("amount_cents"),
  currency: text("currency").default("usd"),
  stripePaymentId: text("stripe_payment_id"),
  txHash: text("tx_hash"),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const workers = pgTable("workers", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name"),
  status: text("status").notNull().default("idle"),
  lastHeartbeat: timestamp("last_heartbeat"),
  capacity: jsonb("capacity"),
  currentJobId: text("current_job_id"),
});
