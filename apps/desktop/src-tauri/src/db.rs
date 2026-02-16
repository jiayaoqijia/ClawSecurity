use chrono::{DateTime, Utc};
use rusqlite::{params, Connection, Result as SqlResult};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;
use thiserror::Error;

#[derive(Error, Debug)]
pub enum DbError {
    #[error("SQLite error: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("finding not found: {0}")]
    NotFound(String),
    #[error("database path error: {0}")]
    PathError(String),
    #[error("lock poisoned")]
    LockPoisoned,
    #[error("{0}")]
    Other(String),
}

/// Severity levels matching the cloud `@clawsec/shared` types.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Critical,
    High,
    Medium,
    Low,
}

impl Severity {
    pub fn as_str(&self) -> &'static str {
        match self {
            Severity::Critical => "critical",
            Severity::High => "high",
            Severity::Medium => "medium",
            Severity::Low => "low",
        }
    }
}

impl std::fmt::Display for Severity {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.as_str())
    }
}

impl std::str::FromStr for Severity {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s {
            "critical" => Ok(Severity::Critical),
            "high" => Ok(Severity::High),
            "medium" => Ok(Severity::Medium),
            "low" => Ok(Severity::Low),
            other => Err(format!("unknown severity: {other}")),
        }
    }
}

/// Source of a local finding, mirrors cloud `source` field.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum FindingSource {
    Watcher,
    Process,
    Network,
    Skill,
}

impl FindingSource {
    pub fn as_str(&self) -> &'static str {
        match self {
            FindingSource::Watcher => "watcher",
            FindingSource::Process => "process",
            FindingSource::Network => "network",
            FindingSource::Skill => "skill",
        }
    }
}

impl std::fmt::Display for FindingSource {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.as_str())
    }
}

/// A local security finding stored in SQLite.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalFinding {
    pub id: String,
    pub scan_id: Option<String>,
    pub source: String,
    pub engine: String,
    pub rule_id: String,
    pub severity: String,
    pub file_path: String,
    pub line_number: Option<i32>,
    pub title: String,
    pub description: Option<String>,
    pub synced_at: Option<String>,
    pub dismissed: bool,
}

/// An agent activity log entry.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActivityLogEntry {
    pub id: i64,
    pub timestamp: String,
    pub agent_name: Option<String>,
    pub pid: Option<i32>,
    pub action: String,
    pub target: Option<String>,
    pub risk_score: Option<f64>,
    pub blocked: bool,
}

/// A rule version record.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuleVersion {
    pub rule_id: String,
    pub version: String,
    pub content: String,
    pub updated_at: Option<String>,
}

/// Input for inserting a new finding.
#[derive(Debug, Clone)]
pub struct InsertFinding {
    pub id: String,
    pub scan_id: Option<String>,
    pub source: FindingSource,
    pub engine: String,
    pub rule_id: String,
    pub severity: Severity,
    pub file_path: String,
    pub line_number: Option<i32>,
    pub title: String,
    pub description: Option<String>,
}

/// Input for inserting an activity log entry.
#[derive(Debug, Clone)]
pub struct InsertActivity {
    pub agent_name: Option<String>,
    pub pid: Option<i32>,
    pub action: String,
    pub target: Option<String>,
    pub risk_score: Option<f64>,
    pub blocked: bool,
}

/// A local alert stored in SQLite.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalAlert {
    pub id: String,
    pub event_type: String,
    pub severity: String,
    pub source: String,
    pub title: String,
    pub description: Option<String>,
    pub pid: Option<i32>,
    pub process_name: Option<String>,
    pub file_path: Option<String>,
    pub remote_addr: Option<String>,
    pub risk_score: Option<f64>,
    pub action_taken: Option<String>,
    pub acknowledged: bool,
    pub created_at: String,
}

/// A quarantine log entry.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalQuarantineEntry {
    pub id: i64,
    pub pid: i32,
    pub process_name: String,
    pub cmdline: String,
    pub reason: String,
    pub action: String,
    pub timestamp: String,
    pub released: bool,
}

/// Input for inserting an alert.
#[derive(Debug, Clone)]
pub struct InsertAlert {
    pub id: String,
    pub event_type: String,
    pub severity: String,
    pub source: String,
    pub title: String,
    pub description: Option<String>,
    pub pid: Option<i32>,
    pub process_name: Option<String>,
    pub file_path: Option<String>,
    pub remote_addr: Option<String>,
    pub risk_score: Option<f64>,
    pub action_taken: Option<String>,
}

/// Input for inserting a quarantine entry.
#[derive(Debug, Clone)]
pub struct InsertQuarantine {
    pub pid: i32,
    pub process_name: String,
    pub cmdline: String,
    pub reason: String,
    pub action: String,
}

/// A stored monitor event.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoredEvent {
    pub id: i64,
    pub event_json: String,
    pub severity: String,
    pub source: String,
    pub created_at: String,
}

/// Aggregate finding counts by severity.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct FindingStats {
    pub critical: i64,
    pub high: i64,
    pub medium: i64,
    pub low: i64,
    pub total: i64,
    pub unsynced: i64,
}

/// SQLite database wrapper for offline-first local storage.
/// Uses Mutex for thread safety since rusqlite::Connection is not Send+Sync.
pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    fn lock(&self) -> Result<std::sync::MutexGuard<'_, Connection>, DbError> {
        self.conn.lock().map_err(|_| DbError::LockPoisoned)
    }

    /// Open or create the SQLite database. Uses the default app data path if `path` is None.
    pub fn new(path: Option<PathBuf>) -> Result<Self, DbError> {
        let db_path = match path {
            Some(p) => p,
            None => {
                let dir = dirs_next_data_dir()?;
                dir.join("clawsec-guard.db")
            }
        };

        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| DbError::PathError(e.to_string()))?;
        }

        let conn = Connection::open(&db_path)?;
        conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")?;
        Ok(Database { conn: Mutex::new(conn) })
    }

    /// Create an in-memory database (for testing).
    pub fn in_memory() -> Result<Self, DbError> {
        let conn = Connection::open_in_memory()?;
        conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")?;
        let db = Database { conn: Mutex::new(conn) };
        db.migrate()?;
        Ok(db)
    }

    /// Run schema migrations.
    pub fn migrate(&self) -> Result<(), DbError> {
        let conn = self.lock()?;
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS local_findings (
                id TEXT PRIMARY KEY,
                scan_id TEXT,
                source TEXT NOT NULL,
                engine TEXT NOT NULL,
                rule_id TEXT NOT NULL,
                severity TEXT NOT NULL,
                file_path TEXT NOT NULL,
                line_number INTEGER,
                title TEXT NOT NULL,
                description TEXT,
                synced_at TEXT,
                dismissed INTEGER DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS agent_activity_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp TEXT DEFAULT (datetime('now')),
                agent_name TEXT,
                pid INTEGER,
                action TEXT NOT NULL,
                target TEXT,
                risk_score REAL,
                blocked INTEGER DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS rule_versions (
                rule_id TEXT PRIMARY KEY,
                version TEXT NOT NULL,
                content TEXT NOT NULL,
                updated_at TEXT
            );

            CREATE INDEX IF NOT EXISTS idx_findings_synced ON local_findings(synced_at);
            CREATE INDEX IF NOT EXISTS idx_findings_severity ON local_findings(severity);
            CREATE INDEX IF NOT EXISTS idx_activity_timestamp ON agent_activity_log(timestamp);

            CREATE TABLE IF NOT EXISTS alerts (
                id TEXT PRIMARY KEY,
                event_type TEXT NOT NULL,
                severity TEXT NOT NULL,
                source TEXT NOT NULL,
                title TEXT NOT NULL,
                description TEXT,
                pid INTEGER,
                process_name TEXT,
                file_path TEXT,
                remote_addr TEXT,
                risk_score REAL,
                action_taken TEXT,
                acknowledged INTEGER DEFAULT 0,
                created_at TEXT DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS quarantine_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                pid INTEGER NOT NULL,
                process_name TEXT NOT NULL,
                cmdline TEXT NOT NULL,
                reason TEXT NOT NULL,
                action TEXT NOT NULL,
                timestamp TEXT DEFAULT (datetime('now')),
                released INTEGER DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS protection_state (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at TEXT DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS monitor_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_json TEXT NOT NULL,
                severity TEXT NOT NULL,
                source TEXT NOT NULL,
                created_at TEXT DEFAULT (datetime('now'))
            );

            CREATE INDEX IF NOT EXISTS idx_alerts_severity ON alerts(severity);
            CREATE INDEX IF NOT EXISTS idx_alerts_created ON alerts(created_at);
            CREATE INDEX IF NOT EXISTS idx_quarantine_pid ON quarantine_log(pid);
            CREATE INDEX IF NOT EXISTS idx_events_created ON monitor_events(created_at);

            CREATE TABLE IF NOT EXISTS file_baselines (
                file_path TEXT PRIMARY KEY,
                sha256_hash TEXT NOT NULL,
                file_size INTEGER,
                last_verified_at TEXT DEFAULT (datetime('now')),
                created_at TEXT DEFAULT (datetime('now'))
            );

            CREATE INDEX IF NOT EXISTS idx_baselines_verified ON file_baselines(last_verified_at);
            ",
        )?;
        Ok(())
    }

    /// Insert a new finding.
    pub fn insert_finding(&self, f: &InsertFinding) -> Result<(), DbError> {
        let conn = self.lock()?;
        conn.execute(
            "INSERT OR REPLACE INTO local_findings
             (id, scan_id, source, engine, rule_id, severity, file_path, line_number, title, description)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                f.id,
                f.scan_id,
                f.source.as_str(),
                f.engine,
                f.rule_id,
                f.severity.as_str(),
                f.file_path,
                f.line_number,
                f.title,
                f.description,
            ],
        )?;
        Ok(())
    }

    /// Get all findings, optionally filtering by dismissed status.
    pub fn get_findings(&self, include_dismissed: bool) -> Result<Vec<LocalFinding>, DbError> {
        let conn = self.lock()?;
        let sql = if include_dismissed {
            "SELECT id, scan_id, source, engine, rule_id, severity, file_path, line_number, title, description, synced_at, dismissed FROM local_findings ORDER BY rowid DESC"
        } else {
            "SELECT id, scan_id, source, engine, rule_id, severity, file_path, line_number, title, description, synced_at, dismissed FROM local_findings WHERE dismissed = 0 ORDER BY rowid DESC"
        };

        let mut stmt = conn.prepare(sql)?;
        let rows = stmt.query_map([], |row| {
            Ok(LocalFinding {
                id: row.get(0)?,
                scan_id: row.get(1)?,
                source: row.get(2)?,
                engine: row.get(3)?,
                rule_id: row.get(4)?,
                severity: row.get(5)?,
                file_path: row.get(6)?,
                line_number: row.get(7)?,
                title: row.get(8)?,
                description: row.get(9)?,
                synced_at: row.get(10)?,
                dismissed: row.get::<_, i32>(11)? != 0,
            })
        })?;

        let mut findings = Vec::new();
        for row in rows {
            findings.push(row?);
        }
        Ok(findings)
    }

    /// Get unsynced findings for cloud upload.
    pub fn get_unsynced_findings(&self) -> Result<Vec<LocalFinding>, DbError> {
        let conn = self.lock()?;
        let mut stmt = conn.prepare(
            "SELECT id, scan_id, source, engine, rule_id, severity, file_path, line_number, title, description, synced_at, dismissed
             FROM local_findings WHERE synced_at IS NULL ORDER BY rowid ASC",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(LocalFinding {
                id: row.get(0)?,
                scan_id: row.get(1)?,
                source: row.get(2)?,
                engine: row.get(3)?,
                rule_id: row.get(4)?,
                severity: row.get(5)?,
                file_path: row.get(6)?,
                line_number: row.get(7)?,
                title: row.get(8)?,
                description: row.get(9)?,
                synced_at: row.get(10)?,
                dismissed: row.get::<_, i32>(11)? != 0,
            })
        })?;

        let mut findings = Vec::new();
        for row in rows {
            findings.push(row?);
        }
        Ok(findings)
    }

    /// Mark findings as synced with current timestamp.
    pub fn mark_synced(&self, ids: &[String]) -> Result<(), DbError> {
        let conn = self.lock()?;
        let now = Utc::now().to_rfc3339();
        for id in ids {
            conn.execute(
                "UPDATE local_findings SET synced_at = ?1 WHERE id = ?2",
                params![now, id],
            )?;
        }
        Ok(())
    }

    /// Dismiss a finding by ID.
    pub fn dismiss_finding(&self, id: &str) -> Result<(), DbError> {
        let conn = self.lock()?;
        let updated = conn.execute(
            "UPDATE local_findings SET dismissed = 1 WHERE id = ?1",
            params![id],
        )?;
        if updated == 0 {
            return Err(DbError::NotFound(id.to_string()));
        }
        Ok(())
    }

    /// Insert an agent activity log entry.
    pub fn insert_activity(&self, a: &InsertActivity) -> Result<i64, DbError> {
        let conn = self.lock()?;
        conn.execute(
            "INSERT INTO agent_activity_log (agent_name, pid, action, target, risk_score, blocked)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                a.agent_name,
                a.pid,
                a.action,
                a.target,
                a.risk_score,
                a.blocked as i32,
            ],
        )?;
        Ok(conn.last_insert_rowid())
    }

    /// Get recent activity log entries.
    pub fn get_activity_log(&self, limit: i64) -> Result<Vec<ActivityLogEntry>, DbError> {
        let conn = self.lock()?;
        let mut stmt = conn.prepare(
            "SELECT id, timestamp, agent_name, pid, action, target, risk_score, blocked
             FROM agent_activity_log ORDER BY id DESC LIMIT ?1",
        )?;
        let rows = stmt.query_map(params![limit], |row| {
            Ok(ActivityLogEntry {
                id: row.get(0)?,
                timestamp: row.get(1)?,
                agent_name: row.get(2)?,
                pid: row.get(3)?,
                action: row.get(4)?,
                target: row.get(5)?,
                risk_score: row.get(6)?,
                blocked: row.get::<_, i32>(7)? != 0,
            })
        })?;

        let mut entries = Vec::new();
        for row in rows {
            entries.push(row?);
        }
        Ok(entries)
    }

    /// Upsert a rule version.
    pub fn upsert_rule(&self, rule: &RuleVersion) -> Result<(), DbError> {
        let conn = self.lock()?;
        conn.execute(
            "INSERT OR REPLACE INTO rule_versions (rule_id, version, content, updated_at)
             VALUES (?1, ?2, ?3, ?4)",
            params![rule.rule_id, rule.version, rule.content, rule.updated_at],
        )?;
        Ok(())
    }

    /// Get all stored rule versions.
    pub fn get_rule_versions(&self) -> Result<Vec<RuleVersion>, DbError> {
        let conn = self.lock()?;
        let mut stmt = conn.prepare(
            "SELECT rule_id, version, content, updated_at FROM rule_versions ORDER BY rule_id",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(RuleVersion {
                rule_id: row.get(0)?,
                version: row.get(1)?,
                content: row.get(2)?,
                updated_at: row.get(3)?,
            })
        })?;

        let mut rules = Vec::new();
        for row in rows {
            rules.push(row?);
        }
        Ok(rules)
    }

    /// Seed the database with built-in security rules on first launch.
    /// Skips seeding if rules already exist (avoids overwriting cloud-updated rules).
    pub fn seed_builtin_rules(&self) -> Result<(), DbError> {
        let existing = self.get_rule_versions()?;
        if !existing.is_empty() {
            return Ok(());
        }

        const BUILTIN_YAMLS: &[&str] = &[
            include_str!("../../../../packages/scanner/src/rules/anthropic-zero-days.yml"),
            include_str!("../../../../packages/scanner/src/rules/openclaw.yaml"),
            include_str!("../../../../packages/scanner/src/rules/supply-chain.yaml"),
        ];

        let now = chrono::Utc::now().to_rfc3339();

        for yaml_content in BUILTIN_YAMLS {
            let doc: serde_yaml::Value = serde_yaml::from_str(yaml_content)
                .map_err(|e| DbError::Other(format!("yaml parse error: {e}")))?;

            let rules = match doc.get("rules").and_then(|r| r.as_sequence()) {
                Some(seq) => seq,
                None => continue,
            };

            for rule_value in rules {
                let rule_id = match rule_value.get("id").and_then(|v| v.as_str()) {
                    Some(id) => id.to_string(),
                    None => continue,
                };

                let content = serde_yaml::to_string(rule_value)
                    .map_err(|e| DbError::Other(format!("yaml serialize error: {e}")))?;

                self.upsert_rule(&RuleVersion {
                    rule_id,
                    version: "1.0.0".to_string(),
                    content,
                    updated_at: Some(now.clone()),
                })?;
            }
        }

        Ok(())
    }

    /// Get aggregate finding statistics.
    pub fn get_stats(&self) -> Result<FindingStats, DbError> {
        let conn = self.lock()?;
        let mut stats = FindingStats::default();
        let mut stmt = conn.prepare(
            "SELECT severity, COUNT(*) FROM local_findings WHERE dismissed = 0 GROUP BY severity",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
        })?;

        for row in rows {
            let (severity, count) = row?;
            match severity.as_str() {
                "critical" => stats.critical = count,
                "high" => stats.high = count,
                "medium" => stats.medium = count,
                "low" => stats.low = count,
                _ => {}
            }
            stats.total += count;
        }

        stats.unsynced = conn.query_row(
            "SELECT COUNT(*) FROM local_findings WHERE synced_at IS NULL AND dismissed = 0",
            [],
            |row| row.get(0),
        )?;

        Ok(stats)
    }

    // --- Alert methods ---

    /// Insert a new alert.
    pub fn insert_alert(&self, a: &InsertAlert) -> Result<(), DbError> {
        let conn = self.lock()?;
        conn.execute(
            "INSERT OR REPLACE INTO alerts
             (id, event_type, severity, source, title, description, pid, process_name, file_path, remote_addr, risk_score, action_taken)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            params![
                a.id,
                a.event_type,
                a.severity,
                a.source,
                a.title,
                a.description,
                a.pid,
                a.process_name,
                a.file_path,
                a.remote_addr,
                a.risk_score,
                a.action_taken,
            ],
        )?;
        Ok(())
    }

    /// Get alerts with optional filters.
    pub fn get_alerts(
        &self,
        limit: i64,
        severity_filter: Option<&str>,
        acknowledged_filter: Option<bool>,
    ) -> Result<Vec<LocalAlert>, DbError> {
        let conn = self.lock()?;

        let mut sql = String::from(
            "SELECT id, event_type, severity, source, title, description, pid, process_name, file_path, remote_addr, risk_score, action_taken, acknowledged, created_at FROM alerts"
        );

        let mut conditions: Vec<String> = Vec::new();
        if severity_filter.is_some() {
            conditions.push("severity = ?1".to_string());
        }
        if let Some(ack) = acknowledged_filter {
            let val = if ack { 1 } else { 0 };
            conditions.push(format!("acknowledged = {}", val));
        }

        if !conditions.is_empty() {
            sql.push_str(" WHERE ");
            sql.push_str(&conditions.join(" AND "));
        }

        sql.push_str(" ORDER BY created_at DESC LIMIT ");
        sql.push_str(&limit.to_string());

        let mut stmt = conn.prepare(&sql)?;

        let map_row = |row: &rusqlite::Row| -> rusqlite::Result<LocalAlert> {
            Ok(LocalAlert {
                id: row.get(0)?,
                event_type: row.get(1)?,
                severity: row.get(2)?,
                source: row.get(3)?,
                title: row.get(4)?,
                description: row.get(5)?,
                pid: row.get(6)?,
                process_name: row.get(7)?,
                file_path: row.get(8)?,
                remote_addr: row.get(9)?,
                risk_score: row.get(10)?,
                action_taken: row.get(11)?,
                acknowledged: row.get::<_, i32>(12)? != 0,
                created_at: row.get(13)?,
            })
        };

        let alerts: Vec<LocalAlert> = if let Some(sev) = severity_filter {
            stmt.query_map(params![sev], map_row)?
                .collect::<rusqlite::Result<Vec<_>>>()?
        } else {
            stmt.query_map([], map_row)?
                .collect::<rusqlite::Result<Vec<_>>>()?
        };

        Ok(alerts)
    }

    /// Acknowledge an alert by ID.
    pub fn acknowledge_alert(&self, id: &str) -> Result<(), DbError> {
        let conn = self.lock()?;
        let updated = conn.execute(
            "UPDATE alerts SET acknowledged = 1 WHERE id = ?1",
            params![id],
        )?;
        if updated == 0 {
            return Err(DbError::NotFound(id.to_string()));
        }
        Ok(())
    }

    /// Get alert count, optionally filtered by severity.
    pub fn get_alert_count(&self, severity: Option<&str>) -> Result<i64, DbError> {
        let conn = self.lock()?;
        let count = if let Some(sev) = severity {
            conn.query_row(
                "SELECT COUNT(*) FROM alerts WHERE severity = ?1",
                params![sev],
                |row| row.get(0),
            )?
        } else {
            conn.query_row("SELECT COUNT(*) FROM alerts", [], |row| row.get(0))?
        };
        Ok(count)
    }

    // --- Quarantine methods ---

    /// Insert a quarantine log entry.
    pub fn insert_quarantine(&self, q: &InsertQuarantine) -> Result<i64, DbError> {
        let conn = self.lock()?;
        conn.execute(
            "INSERT INTO quarantine_log (pid, process_name, cmdline, reason, action)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![q.pid, q.process_name, q.cmdline, q.reason, q.action],
        )?;
        Ok(conn.last_insert_rowid())
    }

    /// Get quarantine log entries.
    pub fn get_quarantine_log(&self, limit: i64) -> Result<Vec<LocalQuarantineEntry>, DbError> {
        let conn = self.lock()?;
        let mut stmt = conn.prepare(
            "SELECT id, pid, process_name, cmdline, reason, action, timestamp, released
             FROM quarantine_log ORDER BY id DESC LIMIT ?1",
        )?;
        let rows = stmt.query_map(params![limit], |row| {
            Ok(LocalQuarantineEntry {
                id: row.get(0)?,
                pid: row.get(1)?,
                process_name: row.get(2)?,
                cmdline: row.get(3)?,
                reason: row.get(4)?,
                action: row.get(5)?,
                timestamp: row.get(6)?,
                released: row.get::<_, i32>(7)? != 0,
            })
        })?;

        let mut entries = Vec::new();
        for row in rows {
            entries.push(row?);
        }
        Ok(entries)
    }

    /// Release a quarantine entry by ID.
    pub fn release_quarantine(&self, id: i64) -> Result<(), DbError> {
        let conn = self.lock()?;
        let updated = conn.execute(
            "UPDATE quarantine_log SET released = 1 WHERE id = ?1",
            params![id],
        )?;
        if updated == 0 {
            return Err(DbError::NotFound(id.to_string()));
        }
        Ok(())
    }

    // --- Protection state methods ---

    /// Get a protection state value by key.
    pub fn get_protection_state(&self, key: &str) -> Result<Option<String>, DbError> {
        let conn = self.lock()?;
        let result = conn.query_row(
            "SELECT value FROM protection_state WHERE key = ?1",
            params![key],
            |row| row.get(0),
        );
        match result {
            Ok(val) => Ok(Some(val)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(DbError::Sqlite(e)),
        }
    }

    /// Set a protection state key-value pair (upsert).
    pub fn set_protection_state(&self, key: &str, value: &str) -> Result<(), DbError> {
        let conn = self.lock()?;
        conn.execute(
            "INSERT OR REPLACE INTO protection_state (key, value, updated_at)
             VALUES (?1, ?2, datetime('now'))",
            params![key, value],
        )?;
        Ok(())
    }

    // --- Monitor event methods ---

    /// Insert a monitor event.
    pub fn insert_monitor_event(
        &self,
        event_json: &str,
        severity: &str,
        source: &str,
    ) -> Result<i64, DbError> {
        let conn = self.lock()?;
        conn.execute(
            "INSERT INTO monitor_events (event_json, severity, source)
             VALUES (?1, ?2, ?3)",
            params![event_json, severity, source],
        )?;
        Ok(conn.last_insert_rowid())
    }

    // --- File baseline methods (drift detection) ---

    /// Upsert a file baseline (insert or update hash + timestamp).
    pub fn upsert_baseline(&self, b: &UpsertBaseline) -> Result<(), DbError> {
        let conn = self.lock()?;
        conn.execute(
            "INSERT INTO file_baselines (file_path, sha256_hash, file_size, last_verified_at)
             VALUES (?1, ?2, ?3, datetime('now'))
             ON CONFLICT(file_path) DO UPDATE SET
                sha256_hash = excluded.sha256_hash,
                file_size = excluded.file_size,
                last_verified_at = datetime('now')",
            params![b.file_path, b.sha256_hash, b.file_size],
        )?;
        Ok(())
    }

    /// Get a file baseline by path.
    pub fn get_baseline(&self, file_path: &str) -> Result<Option<FileBaseline>, DbError> {
        let conn = self.lock()?;
        let result = conn.query_row(
            "SELECT file_path, sha256_hash, file_size, last_verified_at, created_at
             FROM file_baselines WHERE file_path = ?1",
            params![file_path],
            |row| {
                Ok(FileBaseline {
                    file_path: row.get(0)?,
                    sha256_hash: row.get(1)?,
                    file_size: row.get(2)?,
                    last_verified_at: row.get(3)?,
                    created_at: row.get(4)?,
                })
            },
        );
        match result {
            Ok(baseline) => Ok(Some(baseline)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(DbError::Sqlite(e)),
        }
    }

    /// Get all file baselines.
    pub fn get_all_baselines(&self) -> Result<Vec<FileBaseline>, DbError> {
        let conn = self.lock()?;
        let mut stmt = conn.prepare(
            "SELECT file_path, sha256_hash, file_size, last_verified_at, created_at
             FROM file_baselines ORDER BY file_path",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(FileBaseline {
                file_path: row.get(0)?,
                sha256_hash: row.get(1)?,
                file_size: row.get(2)?,
                last_verified_at: row.get(3)?,
                created_at: row.get(4)?,
            })
        })?;

        let mut baselines = Vec::new();
        for row in rows {
            baselines.push(row?);
        }
        Ok(baselines)
    }

    /// Delete a file baseline by path.
    pub fn delete_baseline(&self, file_path: &str) -> Result<(), DbError> {
        let conn = self.lock()?;
        conn.execute(
            "DELETE FROM file_baselines WHERE file_path = ?1",
            params![file_path],
        )?;
        Ok(())
    }

    /// Get recent monitor events.
    pub fn get_monitor_events(&self, limit: i64) -> Result<Vec<StoredEvent>, DbError> {
        let conn = self.lock()?;
        let mut stmt = conn.prepare(
            "SELECT id, event_json, severity, source, created_at
             FROM monitor_events ORDER BY id DESC LIMIT ?1",
        )?;
        let rows = stmt.query_map(params![limit], |row| {
            Ok(StoredEvent {
                id: row.get(0)?,
                event_json: row.get(1)?,
                severity: row.get(2)?,
                source: row.get(3)?,
                created_at: row.get(4)?,
            })
        })?;

        let mut events = Vec::new();
        for row in rows {
            events.push(row?);
        }
        Ok(events)
    }
}

/// A stored file baseline for drift detection.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileBaseline {
    pub file_path: String,
    pub sha256_hash: String,
    pub file_size: Option<i64>,
    pub last_verified_at: Option<String>,
    pub created_at: Option<String>,
}

/// Input for upserting a file baseline.
#[derive(Debug, Clone)]
pub struct UpsertBaseline {
    pub file_path: String,
    pub sha256_hash: String,
    pub file_size: Option<i64>,
}

/// Resolve the platform data directory for ClawSecurity.
fn dirs_next_data_dir() -> Result<PathBuf, DbError> {
    #[cfg(target_os = "macos")]
    {
        let home = std::env::var("HOME").map_err(|e| DbError::PathError(e.to_string()))?;
        Ok(PathBuf::from(home).join("Library/Application Support/com.clawsec.guard"))
    }
    #[cfg(target_os = "linux")]
    {
        let dir = std::env::var("XDG_DATA_HOME").unwrap_or_else(|_| {
            let home = std::env::var("HOME").unwrap_or_else(|_| "/tmp".to_string());
            format!("{home}/.local/share")
        });
        Ok(PathBuf::from(dir).join("com.clawsec.guard"))
    }
    #[cfg(target_os = "windows")]
    {
        let dir =
            std::env::var("APPDATA").map_err(|e| DbError::PathError(e.to_string()))?;
        Ok(PathBuf::from(dir).join("com.clawsec.guard"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_db() -> Database {
        Database::in_memory().expect("in-memory db")
    }

    #[test]
    fn test_migrate_creates_tables() {
        let db = test_db();
        let conn = db.conn.lock().unwrap();
        let count: i64 = conn
            .query_row("SELECT COUNT(*) FROM local_findings", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 0);

        let count: i64 = conn
            .query_row("SELECT COUNT(*) FROM agent_activity_log", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 0);

        let count: i64 = conn
            .query_row("SELECT COUNT(*) FROM rule_versions", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 0);
    }

    #[test]
    fn test_insert_and_get_finding() {
        let db = test_db();
        let finding = InsertFinding {
            id: "f-001".to_string(),
            scan_id: Some("scan-1".to_string()),
            source: FindingSource::Watcher,
            engine: "semgrep".to_string(),
            rule_id: "xss-reflected".to_string(),
            severity: Severity::High,
            file_path: "src/app.ts".to_string(),
            line_number: Some(42),
            title: "Reflected XSS".to_string(),
            description: Some("User input is reflected in response".to_string()),
        };
        db.insert_finding(&finding).unwrap();

        let results = db.get_findings(false).unwrap();
        assert_eq!(results.len(), 1);
        assert_eq!(results[0].id, "f-001");
        assert_eq!(results[0].severity, "high");
        assert_eq!(results[0].source, "watcher");
        assert_eq!(results[0].line_number, Some(42));
        assert!(!results[0].dismissed);
        assert!(results[0].synced_at.is_none());
    }

    #[test]
    fn test_dismiss_finding() {
        let db = test_db();
        let finding = InsertFinding {
            id: "f-002".to_string(),
            scan_id: None,
            source: FindingSource::Process,
            engine: "process-monitor".to_string(),
            rule_id: "dangerous-exec".to_string(),
            severity: Severity::Critical,
            file_path: "/bin/bash".to_string(),
            line_number: None,
            title: "Dangerous command execution".to_string(),
            description: None,
        };
        db.insert_finding(&finding).unwrap();

        assert_eq!(db.get_findings(false).unwrap().len(), 1);
        db.dismiss_finding("f-002").unwrap();
        assert_eq!(db.get_findings(false).unwrap().len(), 0);
        assert_eq!(db.get_findings(true).unwrap().len(), 1);
        assert!(db.get_findings(true).unwrap()[0].dismissed);
    }

    #[test]
    fn test_dismiss_nonexistent_returns_error() {
        let db = test_db();
        let result = db.dismiss_finding("nonexistent");
        assert!(result.is_err());
        assert!(matches!(result.unwrap_err(), DbError::NotFound(_)));
    }

    #[test]
    fn test_unsynced_findings() {
        let db = test_db();
        for i in 0..3 {
            let finding = InsertFinding {
                id: format!("f-{i}"),
                scan_id: None,
                source: FindingSource::Watcher,
                engine: "semgrep".to_string(),
                rule_id: format!("rule-{i}"),
                severity: Severity::Medium,
                file_path: format!("file-{i}.ts"),
                line_number: Some(i),
                title: format!("Finding {i}"),
                description: None,
            };
            db.insert_finding(&finding).unwrap();
        }

        let unsynced = db.get_unsynced_findings().unwrap();
        assert_eq!(unsynced.len(), 3);

        db.mark_synced(&["f-0".to_string(), "f-1".to_string()])
            .unwrap();

        let unsynced = db.get_unsynced_findings().unwrap();
        assert_eq!(unsynced.len(), 1);
        assert_eq!(unsynced[0].id, "f-2");
    }

    #[test]
    fn test_insert_and_get_activity() {
        let db = test_db();
        let activity = InsertActivity {
            agent_name: Some("claude-code".to_string()),
            pid: Some(12345),
            action: "exec".to_string(),
            target: Some("rm -rf /tmp/test".to_string()),
            risk_score: Some(0.9),
            blocked: true,
        };
        let id = db.insert_activity(&activity).unwrap();
        assert!(id > 0);

        let entries = db.get_activity_log(10).unwrap();
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].agent_name.as_deref(), Some("claude-code"));
        assert_eq!(entries[0].pid, Some(12345));
        assert!(entries[0].blocked);
        assert!((entries[0].risk_score.unwrap() - 0.9).abs() < f64::EPSILON);
    }

    #[test]
    fn test_upsert_and_get_rules() {
        let db = test_db();
        let rule = RuleVersion {
            rule_id: "xss-reflected".to_string(),
            version: "1.0.0".to_string(),
            content: "pattern: $X = req.query".to_string(),
            updated_at: Some("2026-01-01T00:00:00Z".to_string()),
        };
        db.upsert_rule(&rule).unwrap();

        let rules = db.get_rule_versions().unwrap();
        assert_eq!(rules.len(), 1);
        assert_eq!(rules[0].version, "1.0.0");

        let updated = RuleVersion {
            rule_id: "xss-reflected".to_string(),
            version: "1.1.0".to_string(),
            content: "pattern: $X = req.query # updated".to_string(),
            updated_at: Some("2026-02-01T00:00:00Z".to_string()),
        };
        db.upsert_rule(&updated).unwrap();

        let rules = db.get_rule_versions().unwrap();
        assert_eq!(rules.len(), 1);
        assert_eq!(rules[0].version, "1.1.0");
    }

    #[test]
    fn test_seed_builtin_rules() {
        let db = test_db();
        // First call seeds rules
        db.seed_builtin_rules().unwrap();
        let rules = db.get_rule_versions().unwrap();
        assert_eq!(rules.len(), 15, "should have 15 built-in rules");

        // Verify some known rule IDs exist
        let ids: Vec<&str> = rules.iter().map(|r| r.rule_id.as_str()).collect();
        assert!(ids.contains(&"openclaw-eval-in-skill"));
        assert!(ids.contains(&"clawsec-azd-001-incomplete-bounds-fix"));
        assert!(ids.contains(&"clawsec-preinstall-script"));

        // All should have version 1.0.0
        assert!(rules.iter().all(|r| r.version == "1.0.0"));
    }

    #[test]
    fn test_seed_builtin_rules_idempotent() {
        let db = test_db();
        db.seed_builtin_rules().unwrap();
        // Second call should be a no-op (rules already exist)
        db.seed_builtin_rules().unwrap();
        let rules = db.get_rule_versions().unwrap();
        assert_eq!(rules.len(), 15, "should still be 15 after second seed");
    }

    #[test]
    fn test_finding_stats() {
        let db = test_db();
        let severities = [
            ("c1", Severity::Critical),
            ("c2", Severity::Critical),
            ("h1", Severity::High),
            ("m1", Severity::Medium),
            ("m2", Severity::Medium),
            ("m3", Severity::Medium),
            ("l1", Severity::Low),
        ];

        for (id, sev) in &severities {
            let finding = InsertFinding {
                id: id.to_string(),
                scan_id: None,
                source: FindingSource::Watcher,
                engine: "semgrep".to_string(),
                rule_id: "test".to_string(),
                severity: sev.clone(),
                file_path: "test.ts".to_string(),
                line_number: None,
                title: "Test".to_string(),
                description: None,
            };
            db.insert_finding(&finding).unwrap();
        }

        let stats = db.get_stats().unwrap();
        assert_eq!(stats.critical, 2);
        assert_eq!(stats.high, 1);
        assert_eq!(stats.medium, 3);
        assert_eq!(stats.low, 1);
        assert_eq!(stats.total, 7);
        assert_eq!(stats.unsynced, 7);

        db.dismiss_finding("c1").unwrap();
        let stats = db.get_stats().unwrap();
        assert_eq!(stats.critical, 1);
        assert_eq!(stats.total, 6);
    }

    #[test]
    fn test_severity_display_and_parse() {
        assert_eq!(Severity::Critical.as_str(), "critical");
        assert_eq!("high".parse::<Severity>().unwrap(), Severity::High);
        assert!("invalid".parse::<Severity>().is_err());
    }

    // --- New guardian shield tests ---

    #[test]
    fn test_migrate_creates_new_tables() {
        let db = test_db();
        let conn = db.conn.lock().unwrap();
        for table in &["alerts", "quarantine_log", "protection_state", "monitor_events"] {
            let count: i64 = conn
                .query_row(&format!("SELECT COUNT(*) FROM {}", table), [], |r| r.get(0))
                .unwrap();
            assert_eq!(count, 0, "table {} should exist and be empty", table);
        }
    }

    #[test]
    fn test_insert_and_get_alert() {
        let db = test_db();
        let alert = InsertAlert {
            id: "alert-001".to_string(),
            event_type: "process_risk".to_string(),
            severity: "critical".to_string(),
            source: "process_monitor".to_string(),
            title: "Suspicious process detected".to_string(),
            description: Some("Process tried to access /etc/shadow".to_string()),
            pid: Some(1234),
            process_name: Some("suspicious-bin".to_string()),
            file_path: None,
            remote_addr: None,
            risk_score: Some(0.95),
            action_taken: Some("blocked".to_string()),
        };
        db.insert_alert(&alert).unwrap();

        let alerts = db.get_alerts(10, None, None).unwrap();
        assert_eq!(alerts.len(), 1);
        assert_eq!(alerts[0].id, "alert-001");
        assert_eq!(alerts[0].severity, "critical");
        assert_eq!(alerts[0].pid, Some(1234));
        assert_eq!(alerts[0].process_name.as_deref(), Some("suspicious-bin"));
        assert!(!alerts[0].acknowledged);
        assert!((alerts[0].risk_score.unwrap() - 0.95).abs() < f64::EPSILON);

        // Filter by severity
        let critical = db.get_alerts(10, Some("critical"), None).unwrap();
        assert_eq!(critical.len(), 1);
        let high = db.get_alerts(10, Some("high"), None).unwrap();
        assert_eq!(high.len(), 0);
    }

    #[test]
    fn test_acknowledge_alert() {
        let db = test_db();
        let alert = InsertAlert {
            id: "alert-ack".to_string(),
            event_type: "file_change".to_string(),
            severity: "high".to_string(),
            source: "watcher".to_string(),
            title: "Sensitive file modified".to_string(),
            description: None,
            pid: None,
            process_name: None,
            file_path: Some("/etc/passwd".to_string()),
            remote_addr: None,
            risk_score: None,
            action_taken: None,
        };
        db.insert_alert(&alert).unwrap();

        let alerts = db.get_alerts(10, None, Some(false)).unwrap();
        assert_eq!(alerts.len(), 1);
        assert!(!alerts[0].acknowledged);

        db.acknowledge_alert("alert-ack").unwrap();

        let alerts = db.get_alerts(10, None, Some(true)).unwrap();
        assert_eq!(alerts.len(), 1);
        assert!(alerts[0].acknowledged);

        // Unacknowledged filter should now return empty
        let unack = db.get_alerts(10, None, Some(false)).unwrap();
        assert_eq!(unack.len(), 0);

        // Acknowledge nonexistent should error
        let result = db.acknowledge_alert("nonexistent");
        assert!(result.is_err());
    }

    #[test]
    fn test_alert_count_by_severity() {
        let db = test_db();
        for (i, sev) in ["critical", "critical", "high", "medium"].iter().enumerate() {
            let alert = InsertAlert {
                id: format!("cnt-{}", i),
                event_type: "test".to_string(),
                severity: sev.to_string(),
                source: "test".to_string(),
                title: format!("Alert {}", i),
                description: None,
                pid: None,
                process_name: None,
                file_path: None,
                remote_addr: None,
                risk_score: None,
                action_taken: None,
            };
            db.insert_alert(&alert).unwrap();
        }

        assert_eq!(db.get_alert_count(None).unwrap(), 4);
        assert_eq!(db.get_alert_count(Some("critical")).unwrap(), 2);
        assert_eq!(db.get_alert_count(Some("high")).unwrap(), 1);
        assert_eq!(db.get_alert_count(Some("medium")).unwrap(), 1);
        assert_eq!(db.get_alert_count(Some("low")).unwrap(), 0);
    }

    #[test]
    fn test_insert_and_get_quarantine() {
        let db = test_db();
        let q = InsertQuarantine {
            pid: 5678,
            process_name: "malware-bin".to_string(),
            cmdline: "malware-bin --steal-data".to_string(),
            reason: "High risk score detected".to_string(),
            action: "suspended".to_string(),
        };
        let id = db.insert_quarantine(&q).unwrap();
        assert!(id > 0);

        let entries = db.get_quarantine_log(10).unwrap();
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].pid, 5678);
        assert_eq!(entries[0].process_name, "malware-bin");
        assert_eq!(entries[0].cmdline, "malware-bin --steal-data");
        assert_eq!(entries[0].action, "suspended");
        assert!(!entries[0].released);
    }

    #[test]
    fn test_release_quarantine() {
        let db = test_db();
        let q = InsertQuarantine {
            pid: 9999,
            process_name: "harmless".to_string(),
            cmdline: "harmless --ok".to_string(),
            reason: "False positive".to_string(),
            action: "suspended".to_string(),
        };
        let id = db.insert_quarantine(&q).unwrap();

        db.release_quarantine(id).unwrap();
        let entries = db.get_quarantine_log(10).unwrap();
        assert_eq!(entries.len(), 1);
        assert!(entries[0].released);

        // Release nonexistent should error
        let result = db.release_quarantine(999999);
        assert!(result.is_err());
    }

    #[test]
    fn test_protection_state_set_get() {
        let db = test_db();

        // Initially no value
        assert_eq!(db.get_protection_state("mode").unwrap(), None);

        // Set and get
        db.set_protection_state("mode", "active").unwrap();
        assert_eq!(
            db.get_protection_state("mode").unwrap(),
            Some("active".to_string())
        );

        // Update existing key
        db.set_protection_state("mode", "paused").unwrap();
        assert_eq!(
            db.get_protection_state("mode").unwrap(),
            Some("paused".to_string())
        );

        // Different key
        db.set_protection_state("last_scan", "2026-01-01").unwrap();
        assert_eq!(
            db.get_protection_state("last_scan").unwrap(),
            Some("2026-01-01".to_string())
        );
    }

    #[test]
    fn test_insert_and_get_monitor_event() {
        let db = test_db();

        let json1 = r#"{"kind":"file_change","file_path":"/tmp/test.rs"}"#;
        let json2 = r#"{"kind":"process_risk","pid":1234}"#;

        let id1 = db.insert_monitor_event(json1, "warning", "watcher").unwrap();
        let id2 = db.insert_monitor_event(json2, "critical", "process_monitor").unwrap();
        assert!(id1 > 0);
        assert!(id2 > id1);

        let events = db.get_monitor_events(10).unwrap();
        assert_eq!(events.len(), 2);
        // Most recent first
        assert_eq!(events[0].severity, "critical");
        assert_eq!(events[0].source, "process_monitor");
        assert_eq!(events[1].severity, "warning");
        assert_eq!(events[1].source, "watcher");

        // Limit works
        let events = db.get_monitor_events(1).unwrap();
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].severity, "critical");
    }
}
