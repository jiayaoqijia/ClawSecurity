import postgres from "postgres";
import { logger } from "../observability/logger.js";

const connectionString = process.env["DATABASE_URL"] ?? "postgres://localhost:5432/clawsec";

/**
 * Run idempotent schema creation on startup.
 * Uses CREATE TABLE IF NOT EXISTS so it's safe to run on every boot.
 */
export async function runMigrations(): Promise<void> {
  const sql = postgres(connectionString, { max: 1 });
  try {
    await sql.unsafe(`
      CREATE EXTENSION IF NOT EXISTS "pgcrypto";

      CREATE TABLE IF NOT EXISTS scans (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        repo_url TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'queued',
        findings_count INTEGER DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS findings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        scan_id UUID NOT NULL REFERENCES scans(id),
        engine TEXT,
        rule_id TEXT,
        severity TEXT,
        file_path TEXT,
        line_number INTEGER,
        title TEXT,
        description TEXT,
        owasp_category TEXT,
        cwe_id TEXT,
        fix_available BOOLEAN DEFAULT FALSE,
        estimated_loc INTEGER DEFAULT 0,
        source TEXT DEFAULT 'cloud',
        fingerprint TEXT
      );

      CREATE TABLE IF NOT EXISTS fixes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        finding_id UUID NOT NULL REFERENCES findings(id),
        patch_content TEXT,
        loc_count INTEGER,
        price_cents INTEGER,
        status TEXT NOT NULL DEFAULT 'pending',
        verification_result JSONB
      );

      CREATE TABLE IF NOT EXISTS payments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        fix_id UUID NOT NULL REFERENCES fixes(id),
        method TEXT,
        amount_cents INTEGER,
        currency TEXT DEFAULT 'usd',
        stripe_payment_id TEXT,
        tx_hash TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS workers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT,
        status TEXT NOT NULL DEFAULT 'idle',
        last_heartbeat TIMESTAMPTZ,
        capacity JSONB,
        current_job_id TEXT
      );

      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        name TEXT,
        role TEXT NOT NULL DEFAULT 'user',
        api_key TEXT,
        github_id TEXT UNIQUE,
        google_id TEXT UNIQUE,
        avatar_url TEXT,
        stripe_customer_id TEXT UNIQUE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS subscriptions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) UNIQUE,
        tier TEXT NOT NULL DEFAULT 'free',
        status TEXT NOT NULL DEFAULT 'active',
        payment_method TEXT,
        stripe_subscription_id TEXT UNIQUE,
        stripe_customer_id TEXT,
        crypto_wallet_address TEXT,
        current_period_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        current_period_end TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
        fixes_used_this_month INTEGER NOT NULL DEFAULT 0,
        usage_reset_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS api_keys (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        key_hash TEXT NOT NULL,
        name TEXT NOT NULL,
        expires_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id TEXT,
        action TEXT NOT NULL,
        resource TEXT NOT NULL,
        resource_id TEXT,
        details JSONB,
        ip_address TEXT,
        user_agent TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS github_integrations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        repo_url TEXT NOT NULL,
        webhook_secret TEXT NOT NULL,
        installation_id TEXT,
        enabled BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS schedules (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        repo_url TEXT NOT NULL,
        cron_expression TEXT NOT NULL,
        engines TEXT[] NOT NULL,
        enabled BOOLEAN NOT NULL DEFAULT TRUE,
        last_run_at TIMESTAMPTZ,
        next_run_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS notification_preferences (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        email_on_scan_complete BOOLEAN NOT NULL DEFAULT TRUE,
        email_on_high_severity BOOLEAN NOT NULL DEFAULT TRUE,
        slack_webhook_url TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS agent_activity_log (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        agent_name TEXT NOT NULL,
        pid INTEGER NOT NULL,
        action TEXT NOT NULL,
        target TEXT NOT NULL,
        risk_score INTEGER NOT NULL DEFAULT 0,
        blocked BOOLEAN NOT NULL DEFAULT FALSE,
        synced_from_desktop BOOLEAN NOT NULL DEFAULT FALSE
      );

      CREATE TABLE IF NOT EXISTS rule_versions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        rule_id TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        content TEXT NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS alerts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id),
        type TEXT NOT NULL,
        severity TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        source TEXT NOT NULL,
        metadata JSONB DEFAULT '{}',
        finding_id TEXT,
        acknowledged_at TIMESTAMPTZ,
        resolved_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS io_events (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id),
        agent_name TEXT NOT NULL,
        pid INTEGER,
        event_type TEXT NOT NULL,
        content TEXT NOT NULL,
        content_hash TEXT NOT NULL,
        detections JSONB DEFAULT '[]',
        alert_id TEXT,
        source TEXT DEFAULT 'desktop-agent',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    logger.info("Database schema migration complete");
  } catch (err) {
    logger.error({ err }, "Database migration failed");
    throw err;
  } finally {
    await sql.end();
  }
}
