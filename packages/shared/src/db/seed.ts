/**
 * Database seed script for ClawSecurity.
 *
 * Creates sample data for development and testing.
 * Idempotent: safe to run multiple times without duplicating data.
 */

// Fixed UUIDs for idempotent seeding
const USER_IDS = {
  admin: "a0000000-0000-0000-0000-000000000001",
  user: "a0000000-0000-0000-0000-000000000002",
};

const SCAN_IDS = {
  completed: "b0000000-0000-0000-0000-000000000001",
  inProgress: "b0000000-0000-0000-0000-000000000002",
  failed: "b0000000-0000-0000-0000-000000000003",
};

const FINDING_IDS = {
  sqlInjection: "c0000000-0000-0000-0000-000000000001",
  xss: "c0000000-0000-0000-0000-000000000002",
  hardcodedSecret: "c0000000-0000-0000-0000-000000000003",
  insecureDeserialize: "c0000000-0000-0000-0000-000000000004",
  pathTraversal: "c0000000-0000-0000-0000-000000000005",
  weakCrypto: "c0000000-0000-0000-0000-000000000006",
  openRedirect: "c0000000-0000-0000-0000-000000000007",
  missingAuth: "c0000000-0000-0000-0000-000000000008",
};

const FIX_IDS = {
  pending: "d0000000-0000-0000-0000-000000000001",
  completed: "d0000000-0000-0000-0000-000000000002",
};

const GITHUB_INTEGRATION_IDS = {
  first: "e0000000-0000-0000-0000-000000000001",
  second: "e0000000-0000-0000-0000-000000000002",
};

const SCHEDULE_IDS = {
  daily: "f0000000-0000-0000-0000-000000000001",
  weekly: "f0000000-0000-0000-0000-000000000002",
};

const NOTIFICATION_PREF_IDS = {
  admin: "aa000000-0000-0000-0000-000000000001",
  user: "aa000000-0000-0000-0000-000000000002",
};

export function getSeedUsers() {
  return [
    {
      id: USER_IDS.admin,
      email: "admin@clawsec.dev",
      passwordHash: "$2b$10$fakehashforadminuser000000000000000000000000000000",
      name: "Admin User",
      role: "admin",
      apiKey: "clawsec_test_admin_key_000",
      githubId: "admin-gh-12345",
      avatarUrl: "https://avatars.example.com/admin.png",
    },
    {
      id: USER_IDS.user,
      email: "user@clawsec.dev",
      passwordHash: "$2b$10$fakehashforregularuser0000000000000000000000000000",
      name: "Regular User",
      role: "user",
      apiKey: "clawsec_test_user_key_0000",
      githubId: "user-gh-67890",
      avatarUrl: "https://avatars.example.com/user.png",
    },
  ];
}

export function getSeedScans() {
  const now = new Date();
  return [
    {
      id: SCAN_IDS.completed,
      repoUrl: "https://github.com/example/vulnerable-app",
      status: "completed",
      findingsCount: 5,
      createdAt: new Date(now.getTime() - 86_400_000),
      updatedAt: new Date(now.getTime() - 85_000_000),
    },
    {
      id: SCAN_IDS.inProgress,
      repoUrl: "https://github.com/example/web-service",
      status: "running",
      findingsCount: 0,
      createdAt: new Date(now.getTime() - 3_600_000),
      updatedAt: new Date(now.getTime() - 3_600_000),
    },
    {
      id: SCAN_IDS.failed,
      repoUrl: "https://github.com/example/private-repo",
      status: "failed",
      findingsCount: 0,
      createdAt: new Date(now.getTime() - 172_800_000),
      updatedAt: new Date(now.getTime() - 172_000_000),
    },
  ];
}

export function getSeedFindings() {
  return [
    {
      id: FINDING_IDS.sqlInjection,
      scanId: SCAN_IDS.completed,
      engine: "semgrep",
      ruleId: "sql-injection-concat",
      severity: "critical",
      filePath: "src/db/queries.ts",
      lineNumber: 42,
      title: "SQL Injection via string concatenation",
      description: "User input is concatenated directly into a SQL query without parameterization.",
      owaspCategory: "A03:2021-Injection",
      cweId: "CWE-89",
      fixAvailable: true,
      estimatedLoc: 8,
    },
    {
      id: FINDING_IDS.xss,
      scanId: SCAN_IDS.completed,
      engine: "semgrep",
      ruleId: "xss-dangerouslySetInnerHTML",
      severity: "high",
      filePath: "src/components/Comment.tsx",
      lineNumber: 15,
      title: "Cross-Site Scripting (XSS) via dangerouslySetInnerHTML",
      description: "Unsanitized user input passed to dangerouslySetInnerHTML.",
      owaspCategory: "A03:2021-Injection",
      cweId: "CWE-79",
      fixAvailable: true,
      estimatedLoc: 5,
    },
    {
      id: FINDING_IDS.hardcodedSecret,
      scanId: SCAN_IDS.completed,
      engine: "semgrep",
      ruleId: "hardcoded-secret",
      severity: "critical",
      filePath: "src/config.ts",
      lineNumber: 7,
      title: "Hardcoded API secret in source code",
      description: "An API key or secret is hardcoded in the source code.",
      owaspCategory: "A07:2021-Identification and Authentication Failures",
      cweId: "CWE-798",
      fixAvailable: true,
      estimatedLoc: 3,
    },
    {
      id: FINDING_IDS.insecureDeserialize,
      scanId: SCAN_IDS.completed,
      engine: "semgrep",
      ruleId: "insecure-deserialization",
      severity: "high",
      filePath: "src/api/handlers.ts",
      lineNumber: 88,
      title: "Insecure deserialization of user input",
      description: "JSON.parse is used on untrusted input without validation or type checking.",
      owaspCategory: "A08:2021-Software and Data Integrity Failures",
      cweId: "CWE-502",
      fixAvailable: false,
      estimatedLoc: 12,
    },
    {
      id: FINDING_IDS.pathTraversal,
      scanId: SCAN_IDS.completed,
      engine: "semgrep",
      ruleId: "path-traversal",
      severity: "high",
      filePath: "src/files/download.ts",
      lineNumber: 23,
      title: "Path traversal in file download handler",
      description: "User-supplied file path is used without sanitization to read files from disk.",
      owaspCategory: "A01:2021-Broken Access Control",
      cweId: "CWE-22",
      fixAvailable: true,
      estimatedLoc: 6,
    },
    {
      id: FINDING_IDS.weakCrypto,
      scanId: SCAN_IDS.completed,
      engine: "trivy",
      ruleId: "weak-crypto-md5",
      severity: "medium",
      filePath: "src/auth/hash.ts",
      lineNumber: 11,
      title: "Use of weak cryptographic hash (MD5)",
      description: "MD5 is used for hashing, which is cryptographically weak.",
      owaspCategory: "A02:2021-Cryptographic Failures",
      cweId: "CWE-328",
      fixAvailable: true,
      estimatedLoc: 4,
    },
    {
      id: FINDING_IDS.openRedirect,
      scanId: SCAN_IDS.completed,
      engine: "osv-scanner",
      ruleId: "open-redirect",
      severity: "medium",
      filePath: "src/auth/callback.ts",
      lineNumber: 34,
      title: "Open redirect in OAuth callback",
      description: "Redirect URL is taken from query parameter without validation.",
      owaspCategory: "A01:2021-Broken Access Control",
      cweId: "CWE-601",
      fixAvailable: false,
      estimatedLoc: 10,
    },
    {
      id: FINDING_IDS.missingAuth,
      scanId: SCAN_IDS.completed,
      engine: "semgrep",
      ruleId: "missing-auth-check",
      severity: "low",
      filePath: "src/api/admin.ts",
      lineNumber: 5,
      title: "Missing authentication check on admin endpoint",
      description: "Admin endpoint handler does not verify user authentication.",
      owaspCategory: "A07:2021-Identification and Authentication Failures",
      cweId: "CWE-306",
      fixAvailable: false,
      estimatedLoc: 15,
    },
  ];
}

export function getSeedFixes() {
  return [
    {
      id: FIX_IDS.pending,
      findingId: FINDING_IDS.sqlInjection,
      patchContent: `--- a/src/db/queries.ts\n+++ b/src/db/queries.ts\n@@ -40,5 +40,5 @@\n-  const result = db.query(\`SELECT * FROM users WHERE id = '\${userId}'\`);\n+  const result = db.query("SELECT * FROM users WHERE id = $1", [userId]);`,
      locCount: 8,
      priceCents: 8,
      status: "pending",
      verificationResult: null,
    },
    {
      id: FIX_IDS.completed,
      findingId: FINDING_IDS.xss,
      patchContent: `--- a/src/components/Comment.tsx\n+++ b/src/components/Comment.tsx\n@@ -13,5 +13,5 @@\n-  return <div dangerouslySetInnerHTML={{ __html: comment.body }} />;\n+  return <div>{DOMPurify.sanitize(comment.body)}</div>;`,
      locCount: 5,
      priceCents: 5,
      status: "completed",
      verificationResult: { passed: true, testsRun: 12, testsPassed: 12 },
    },
  ];
}

export function getSeedGithubIntegrations() {
  return [
    {
      id: GITHUB_INTEGRATION_IDS.first,
      userId: USER_IDS.admin,
      repoUrl: "https://github.com/example/vulnerable-app",
      webhookSecret: "whsec_test_secret_admin_000000000",
      installationId: "inst-100001",
      enabled: true,
    },
    {
      id: GITHUB_INTEGRATION_IDS.second,
      userId: USER_IDS.user,
      repoUrl: "https://github.com/example/web-service",
      webhookSecret: "whsec_test_secret_user_0000000000",
      installationId: "inst-100002",
      enabled: true,
    },
  ];
}

export function getSeedSchedules() {
  const now = new Date();
  return [
    {
      id: SCHEDULE_IDS.daily,
      userId: USER_IDS.admin,
      repoUrl: "https://github.com/example/vulnerable-app",
      cronExpression: "0 2 * * *",
      engines: ["semgrep", "trivy"],
      enabled: true,
      lastRunAt: new Date(now.getTime() - 86_400_000),
      nextRunAt: new Date(now.getTime() + 86_400_000),
    },
    {
      id: SCHEDULE_IDS.weekly,
      userId: USER_IDS.user,
      repoUrl: "https://github.com/example/web-service",
      cronExpression: "0 3 * * 1",
      engines: ["semgrep", "osv-scanner"],
      enabled: false,
      lastRunAt: null,
      nextRunAt: null,
    },
  ];
}

export function getSeedNotificationPreferences() {
  return [
    {
      id: NOTIFICATION_PREF_IDS.admin,
      userId: USER_IDS.admin,
      emailOnScanComplete: true,
      emailOnHighSeverity: true,
      slackWebhookUrl: "https://hooks.slack.example.com/services/T00/B00/fake",
    },
    {
      id: NOTIFICATION_PREF_IDS.user,
      userId: USER_IDS.user,
      emailOnScanComplete: false,
      emailOnHighSeverity: true,
      slackWebhookUrl: null,
    },
  ];
}

/** All seed data collected in one object. */
export function getAllSeedData() {
  return {
    users: getSeedUsers(),
    scans: getSeedScans(),
    findings: getSeedFindings(),
    fixes: getSeedFixes(),
    githubIntegrations: getSeedGithubIntegrations(),
    schedules: getSeedSchedules(),
    notificationPreferences: getSeedNotificationPreferences(),
  };
}

/**
 * Seed the database with sample data.
 * Requires a Drizzle db instance. Idempotent via ON CONFLICT DO NOTHING.
 */
export async function seedDatabase(db?: unknown): Promise<void> {
  if (!db) {
    // When run as a CLI script, dynamically import postgres + drizzle
    const postgres = (await import("postgres")).default;
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const sql = postgres(process.env["DATABASE_URL"] ?? "postgres://localhost:5432/clawsec", {
      max: 1,
    });
    const drizzleDb = drizzle(sql);

    try {
      await insertSeedData(drizzleDb);
      console.log("Seed complete.");
    } finally {
      await sql.end();
    }
    return;
  }

  await insertSeedData(db);
}

async function insertSeedData(db: unknown): Promise<void> {
  // Use raw SQL via the db to insert with ON CONFLICT DO NOTHING
  // This makes seeding idempotent
  const data = getAllSeedData();

  const execute = (db as { execute: (query: unknown) => Promise<unknown> }).execute;
  if (typeof execute !== "function") {
    throw new Error("Database instance must have an execute method");
  }

  console.log("Seeding users...");
  for (const user of data.users) {
    try {
      await (db as { execute: (q: unknown) => Promise<unknown> }).execute(
        { sql: `INSERT INTO users (id, email, password_hash, name, role, api_key, github_id, avatar_url) VALUES ('${user.id}', '${user.email}', '${user.passwordHash}', '${user.name}', '${user.role}', '${user.apiKey}', '${user.githubId}', '${user.avatarUrl}') ON CONFLICT (id) DO NOTHING` },
      );
    } catch (err) {
      console.log(`  Skipping user ${user.email} (may already exist)`);
    }
  }

  console.log("Seeding scans...");
  for (const scan of data.scans) {
    try {
      await (db as { execute: (q: unknown) => Promise<unknown> }).execute(
        { sql: `INSERT INTO scans (id, repo_url, status, findings_count) VALUES ('${scan.id}', '${scan.repoUrl}', '${scan.status}', ${scan.findingsCount}) ON CONFLICT (id) DO NOTHING` },
      );
    } catch (err) {
      console.log(`  Skipping scan ${scan.id} (may already exist)`);
    }
  }

  console.log("Seeding findings...");
  for (const finding of data.findings) {
    try {
      await (db as { execute: (q: unknown) => Promise<unknown> }).execute(
        { sql: `INSERT INTO findings (id, scan_id, engine, rule_id, severity, file_path, line_number, title, description, owasp_category, cwe_id, fix_available, estimated_loc) VALUES ('${finding.id}', '${finding.scanId}', '${finding.engine}', '${finding.ruleId}', '${finding.severity}', '${finding.filePath}', ${finding.lineNumber}, '${finding.title}', '${finding.description.replace(/'/g, "''")}', '${finding.owaspCategory}', '${finding.cweId}', ${finding.fixAvailable}, ${finding.estimatedLoc}) ON CONFLICT (id) DO NOTHING` },
      );
    } catch (err) {
      console.log(`  Skipping finding ${finding.id} (may already exist)`);
    }
  }

  console.log("Seeding fixes...");
  for (const fix of data.fixes) {
    try {
      const verificationJson = fix.verificationResult ? `'${JSON.stringify(fix.verificationResult)}'` : "NULL";
      await (db as { execute: (q: unknown) => Promise<unknown> }).execute(
        { sql: `INSERT INTO fixes (id, finding_id, patch_content, loc_count, price_cents, status, verification_result) VALUES ('${fix.id}', '${fix.findingId}', '${fix.patchContent.replace(/'/g, "''")}', ${fix.locCount}, ${fix.priceCents}, '${fix.status}', ${verificationJson}) ON CONFLICT (id) DO NOTHING` },
      );
    } catch (err) {
      console.log(`  Skipping fix ${fix.id} (may already exist)`);
    }
  }

  console.log("Seeding GitHub integrations...");
  for (const gh of data.githubIntegrations) {
    try {
      await (db as { execute: (q: unknown) => Promise<unknown> }).execute(
        { sql: `INSERT INTO github_integrations (id, user_id, repo_url, webhook_secret, installation_id, enabled) VALUES ('${gh.id}', '${gh.userId}', '${gh.repoUrl}', '${gh.webhookSecret}', '${gh.installationId}', ${gh.enabled}) ON CONFLICT (id) DO NOTHING` },
      );
    } catch (err) {
      console.log(`  Skipping GitHub integration ${gh.id} (may already exist)`);
    }
  }

  console.log("Seeding schedules...");
  for (const sched of data.schedules) {
    try {
      const enginesArr = `{${sched.engines.map((e) => `"${e}"`).join(",")}}`;
      await (db as { execute: (q: unknown) => Promise<unknown> }).execute(
        { sql: `INSERT INTO schedules (id, user_id, repo_url, cron_expression, engines, enabled) VALUES ('${sched.id}', '${sched.userId}', '${sched.repoUrl}', '${sched.cronExpression}', '${enginesArr}', ${sched.enabled}) ON CONFLICT (id) DO NOTHING` },
      );
    } catch (err) {
      console.log(`  Skipping schedule ${sched.id} (may already exist)`);
    }
  }

  console.log("Seeding notification preferences...");
  for (const pref of data.notificationPreferences) {
    try {
      const slackVal = pref.slackWebhookUrl ? `'${pref.slackWebhookUrl}'` : "NULL";
      await (db as { execute: (q: unknown) => Promise<unknown> }).execute(
        { sql: `INSERT INTO notification_preferences (id, user_id, email_on_scan_complete, email_on_high_severity, slack_webhook_url) VALUES ('${pref.id}', '${pref.userId}', ${pref.emailOnScanComplete}, ${pref.emailOnHighSeverity}, ${slackVal}) ON CONFLICT (id) DO NOTHING` },
      );
    } catch (err) {
      console.log(`  Skipping notification prefs ${pref.id} (may already exist)`);
    }
  }
}

// Run directly with tsx
const isMainModule = import.meta.url.endsWith(process.argv[1]?.replace(/\\/g, "/") ?? "");
if (isMainModule) {
  seedDatabase().catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
}
