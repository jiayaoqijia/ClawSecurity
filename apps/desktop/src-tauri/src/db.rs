use chrono::{DateTime, Utc};
use rusqlite::{params, Connection, Result as SqlResult};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use thiserror::Error;

#[derive(Error, Debug)]
pub enum DbError {
    #[error("SQLite error: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("finding not found: {0}")]
    NotFound(String),
    #[error("database path error: {0}")]
    PathError(String),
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
pub struct Database {
    conn: Connection,
}

impl Database {
    /// Open or create the SQLite database. Uses the default app data path if `path` is None.
    pub fn new(path: Option<PathBuf>) -> Result<Self, DbError> {
        let db_path = match path {
            Some(p) => p,
            None => {
                let dir = dirs_next_data_dir()?;
                dir.join("clawsec-guard.db")
            }
        };

        // Ensure parent directory exists
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| DbError::PathError(e.to_string()))?;
        }

        let conn = Connection::open(&db_path)?;
        conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")?;
        Ok(Database { conn })
    }

    /// Create an in-memory database (for testing).
    pub fn in_memory() -> Result<Self, DbError> {
        let conn = Connection::open_in_memory()?;
        conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")?;
        let db = Database { conn };
        db.migrate()?;
        Ok(db)
    }

    /// Run schema migrations.
    pub fn migrate(&self) -> Result<(), DbError> {
        self.conn.execute_batch(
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
            ",
        )?;
        Ok(())
    }

    /// Insert a new finding.
    pub fn insert_finding(&self, f: &InsertFinding) -> Result<(), DbError> {
        self.conn.execute(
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
        let sql = if include_dismissed {
            "SELECT id, scan_id, source, engine, rule_id, severity, file_path, line_number, title, description, synced_at, dismissed FROM local_findings ORDER BY rowid DESC"
        } else {
            "SELECT id, scan_id, source, engine, rule_id, severity, file_path, line_number, title, description, synced_at, dismissed FROM local_findings WHERE dismissed = 0 ORDER BY rowid DESC"
        };

        let mut stmt = self.conn.prepare(sql)?;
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
        let mut stmt = self.conn.prepare(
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
        let now = Utc::now().to_rfc3339();
        for id in ids {
            self.conn.execute(
                "UPDATE local_findings SET synced_at = ?1 WHERE id = ?2",
                params![now, id],
            )?;
        }
        Ok(())
    }

    /// Dismiss a finding by ID.
    pub fn dismiss_finding(&self, id: &str) -> Result<(), DbError> {
        let updated = self.conn.execute(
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
        self.conn.execute(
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
        Ok(self.conn.last_insert_rowid())
    }

    /// Get recent activity log entries.
    pub fn get_activity_log(&self, limit: i64) -> Result<Vec<ActivityLogEntry>, DbError> {
        let mut stmt = self.conn.prepare(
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
        self.conn.execute(
            "INSERT OR REPLACE INTO rule_versions (rule_id, version, content, updated_at)
             VALUES (?1, ?2, ?3, ?4)",
            params![rule.rule_id, rule.version, rule.content, rule.updated_at],
        )?;
        Ok(())
    }

    /// Get all stored rule versions.
    pub fn get_rule_versions(&self) -> Result<Vec<RuleVersion>, DbError> {
        let mut stmt = self.conn.prepare(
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

    /// Get aggregate finding statistics.
    pub fn get_stats(&self) -> Result<FindingStats, DbError> {
        let mut stats = FindingStats::default();
        let mut stmt = self.conn.prepare(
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

        stats.unsynced = self.conn.query_row(
            "SELECT COUNT(*) FROM local_findings WHERE synced_at IS NULL AND dismissed = 0",
            [],
            |row| row.get(0),
        )?;

        Ok(stats)
    }
}

/// Resolve the platform data directory for ClawSec Guard.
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
        // Verify tables exist by querying them
        let count: i64 = db
            .conn
            .query_row("SELECT COUNT(*) FROM local_findings", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 0);

        let count: i64 = db
            .conn
            .query_row("SELECT COUNT(*) FROM agent_activity_log", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 0);

        let count: i64 = db
            .conn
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

        // Before dismissal: visible in non-dismissed query
        assert_eq!(db.get_findings(false).unwrap().len(), 1);

        db.dismiss_finding("f-002").unwrap();

        // After dismissal: hidden from non-dismissed, visible with include_dismissed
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

        // Mark first two as synced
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

        // Upsert updates version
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

        // Dismiss one critical -- should drop from stats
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
}
