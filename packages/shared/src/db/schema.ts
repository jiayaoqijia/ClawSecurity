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
  source: text("source").default("cloud"),
  fingerprint: text("fingerprint"),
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

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name"),
  role: text("role").notNull().default("user"),
  apiKey: text("api_key"),
  githubId: text("github_id").unique(),
  googleId: text("google_id").unique(),
  avatarUrl: text("avatar_url"),
  stripeCustomerId: text("stripe_customer_id").unique(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id)
    .unique(),
  tier: text("tier").notNull().default("free"),
  status: text("status").notNull().default("active"),
  paymentMethod: text("payment_method"),
  stripeSubscriptionId: text("stripe_subscription_id").unique(),
  stripeCustomerId: text("stripe_customer_id"),
  cryptoWalletAddress: text("crypto_wallet_address"),
  currentPeriodStart: timestamp("current_period_start").notNull().defaultNow(),
  currentPeriodEnd: timestamp("current_period_end").notNull().defaultNow(),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  fixesUsedThisMonth: integer("fixes_used_this_month").notNull().default(0),
  usageResetAt: timestamp("usage_reset_at").notNull().defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const apiKeys = pgTable("api_keys", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  keyHash: text("key_hash").notNull(),
  name: text("name").notNull(),
  expiresAt: timestamp("expires_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id"),
  action: text("action").notNull(),
  resource: text("resource").notNull(),
  resourceId: text("resource_id"),
  details: jsonb("details"),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const githubIntegrations = pgTable("github_integrations", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  repoUrl: text("repo_url").notNull(),
  webhookSecret: text("webhook_secret").notNull(),
  installationId: text("installation_id"),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const schedules = pgTable("schedules", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  repoUrl: text("repo_url").notNull(),
  cronExpression: text("cron_expression").notNull(),
  engines: text("engines").array().notNull(),
  enabled: boolean("enabled").notNull().default(true),
  lastRunAt: timestamp("last_run_at"),
  nextRunAt: timestamp("next_run_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const notificationPreferences = pgTable("notification_preferences", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  emailOnScanComplete: boolean("email_on_scan_complete").notNull().default(true),
  emailOnHighSeverity: boolean("email_on_high_severity").notNull().default(true),
  slackWebhookUrl: text("slack_webhook_url"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const agentActivityLog = pgTable("agent_activity_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  timestamp: timestamp("timestamp").notNull().defaultNow(),
  agentName: text("agent_name").notNull(),
  pid: integer("pid").notNull(),
  action: text("action").notNull(),
  target: text("target").notNull(),
  riskScore: integer("risk_score").notNull().default(0),
  blocked: boolean("blocked").notNull().default(false),
  syncedFromDesktop: boolean("synced_from_desktop").notNull().default(false),
});

export const ruleVersions = pgTable("rule_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  ruleId: text("rule_id").notNull(),
  version: integer("version").notNull().default(1),
  content: text("content").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const alerts = pgTable("alerts", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  type: text("type").notNull(),
  severity: text("severity").notNull(),
  status: text("status").notNull().default("open"),
  title: text("title").notNull(),
  description: text("description").notNull(),
  source: text("source").notNull(),
  metadata: jsonb("metadata").default({}),
  findingId: text("finding_id"),
  acknowledgedAt: timestamp("acknowledged_at"),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const policies = pgTable("policies", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  enabled: boolean("enabled").notNull().default(true),
  priority: integer("priority").notNull().default(0),
  railType: text("rail_type").notNull(),
  conditions: jsonb("conditions").notNull(),
  actions: jsonb("actions").notNull(),
  scope: jsonb("scope"),
  owaspRisks: jsonb("owasp_risks"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const advisories = pgTable("advisories", {
  id: text("id").primaryKey(),
  severity: text("severity").notNull(),
  type: text("type").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  cvssScore: integer("cvss_score"),
  nvdUrl: text("nvd_url"),
  affectedSkills: jsonb("affected_skills").default([]),
  action: text("action").notNull(),
  source: text("source").notNull().default("nvd"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const skillScans = pgTable("skill_scans", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  skillName: text("skill_name").notNull(),
  skillPath: text("skill_path").notNull(),
  trustLevel: text("trust_level").notNull().default("unknown"),
  integrityStatus: text("integrity_status").notNull().default("no_baseline"),
  findingsCount: integer("findings_count").default(0),
  findings: jsonb("findings").default([]),
  scannedAt: timestamp("scanned_at").defaultNow(),
});

export const fileBaselines = pgTable("file_baselines", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  skillName: text("skill_name").notNull(),
  filePath: text("file_path").notNull(),
  sha256: text("sha256").notNull(),
  status: text("status").notNull().default("match"),
  verifiedAt: timestamp("verified_at").defaultNow(),
});

export const ioEvents = pgTable("io_events", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  agentName: text("agent_name").notNull(),
  pid: integer("pid"),
  eventType: text("event_type").notNull(),
  content: text("content").notNull(),
  contentHash: text("content_hash").notNull(),
  detections: jsonb("detections").default([]),
  alertId: text("alert_id"),
  source: text("source").default("desktop-agent"),
  createdAt: timestamp("created_at").defaultNow(),
});
