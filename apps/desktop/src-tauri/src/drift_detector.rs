use crate::db::{Database, UpsertBaseline};
use crate::event_bus::{EventSeverity, MonitorEvent};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use thiserror::Error;
use tracing::{info, warn};

#[derive(Error, Debug)]
pub enum DriftError {
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
    #[error("db error: {0}")]
    Db(#[from] crate::db::DbError),
}

/// The result of checking a single file for drift.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DriftStatus {
    /// First scan: baseline was created.
    BaselineCreated,
    /// Hash matches stored baseline.
    Unchanged,
    /// Hash differs from stored baseline.
    Drifted,
    /// File no longer exists.
    Missing,
}

/// A single drift check result.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DriftResult {
    pub file_path: String,
    pub status: DriftStatus,
    pub current_hash: Option<String>,
    pub baseline_hash: Option<String>,
}

/// Known agent config file patterns to monitor for drift.
const MONITORED_FILE_NAMES: &[&str] = &[
    "SOUL.md",
    "IDENTITY.md",
    "SKILL.md",
    "CLAUDE.md",
    ".clawsec.yml",
    ".clawsec.yaml",
];

/// Known agent config directory paths (relative to home).
const MONITORED_CONFIG_PATHS: &[&str] = &[
    ".openclaw/config.json",
    ".claude/CLAUDE.md",
    ".claude/settings.json",
];

/// Compute SHA256 hex digest of file contents.
pub fn sha256_file(path: &Path) -> Result<String, std::io::Error> {
    let contents = std::fs::read(path)?;
    Ok(sha256_bytes(&contents))
}

/// Compute SHA256 hex digest of a byte slice.
pub fn sha256_bytes(data: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(data);
    let result = hasher.finalize();
    hex_encode(&result)
}

/// Encode bytes as lowercase hex string.
fn hex_encode(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{:02x}", b)).collect()
}

/// Drift detector that monitors critical agent config files for unauthorized changes.
pub struct DriftDetector {
    /// Extra file paths to monitor beyond the defaults.
    extra_paths: Vec<PathBuf>,
}

impl DriftDetector {
    pub fn new() -> Self {
        DriftDetector {
            extra_paths: Vec::new(),
        }
    }

    /// Add an extra file path to monitor.
    pub fn add_monitored_path(&mut self, path: PathBuf) {
        self.extra_paths.push(path);
    }

    /// Discover config files that should be monitored in a project directory.
    pub fn discover_config_files(project_dir: &Path) -> Vec<PathBuf> {
        let mut files = Vec::new();

        // Walk the project directory for known config file names
        if let Ok(entries) = std::fs::read_dir(project_dir) {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                if MONITORED_FILE_NAMES.contains(&name.as_str()) {
                    files.push(entry.path());
                }
            }
        }

        // Check .claude/ subdirectory
        let claude_dir = project_dir.join(".claude");
        if claude_dir.is_dir() {
            for name in &["CLAUDE.md", "settings.json"] {
                let p = claude_dir.join(name);
                if p.exists() {
                    files.push(p);
                }
            }
        }

        // Check home directory config paths
        if let Ok(home) = std::env::var("HOME") {
            let home = PathBuf::from(home);
            for rel_path in MONITORED_CONFIG_PATHS {
                let p = home.join(rel_path);
                if p.exists() {
                    files.push(p);
                }
            }
        }

        files
    }

    /// Check a single file against its stored baseline.
    /// If no baseline exists, creates one and returns BaselineCreated.
    /// If baseline exists and hash matches, returns Unchanged.
    /// If baseline exists and hash differs, returns Drifted.
    /// If file no longer exists, returns Missing.
    pub fn check_file(&self, file_path: &Path, db: &Database) -> Result<DriftResult, DriftError> {
        let path_str = file_path.to_string_lossy().to_string();

        // Check if file exists
        if !file_path.exists() {
            let baseline = db.get_baseline(&path_str)?;
            if baseline.is_some() {
                warn!("Monitored file missing: {}", path_str);
                return Ok(DriftResult {
                    file_path: path_str,
                    status: DriftStatus::Missing,
                    current_hash: None,
                    baseline_hash: baseline.map(|b| b.sha256_hash),
                });
            }
            // File never existed, nothing to report
            return Ok(DriftResult {
                file_path: path_str,
                status: DriftStatus::Missing,
                current_hash: None,
                baseline_hash: None,
            });
        }

        let current_hash = sha256_file(file_path)?;
        let file_size = std::fs::metadata(file_path)?.len() as i64;

        // Check for existing baseline
        let existing = db.get_baseline(&path_str)?;

        match existing {
            None => {
                // First scan: store baseline
                info!("Creating baseline for: {}", path_str);
                db.upsert_baseline(&UpsertBaseline {
                    file_path: path_str.clone(),
                    sha256_hash: current_hash.clone(),
                    file_size: Some(file_size),
                })?;
                Ok(DriftResult {
                    file_path: path_str,
                    status: DriftStatus::BaselineCreated,
                    current_hash: Some(current_hash),
                    baseline_hash: None,
                })
            }
            Some(baseline) => {
                if baseline.sha256_hash == current_hash {
                    // Update last_verified_at timestamp
                    db.upsert_baseline(&UpsertBaseline {
                        file_path: path_str.clone(),
                        sha256_hash: current_hash.clone(),
                        file_size: Some(file_size),
                    })?;
                    Ok(DriftResult {
                        file_path: path_str,
                        status: DriftStatus::Unchanged,
                        current_hash: Some(current_hash),
                        baseline_hash: Some(baseline.sha256_hash),
                    })
                } else {
                    warn!(
                        "Config drift detected: {} (baseline: {}, current: {})",
                        path_str, baseline.sha256_hash, current_hash
                    );
                    Ok(DriftResult {
                        file_path: path_str,
                        status: DriftStatus::Drifted,
                        current_hash: Some(current_hash),
                        baseline_hash: Some(baseline.sha256_hash),
                    })
                }
            }
        }
    }

    /// Check all monitored files in a project directory.
    /// Returns drift results and emits MonitorEvents for any drifted/missing files.
    pub fn check_all(
        &self,
        project_dir: &Path,
        db: &Database,
    ) -> Result<Vec<DriftResult>, DriftError> {
        let mut all_paths = Self::discover_config_files(project_dir);
        all_paths.extend(self.extra_paths.clone());

        let mut results = Vec::new();
        for path in &all_paths {
            let result = self.check_file(path, db)?;
            results.push(result);
        }

        Ok(results)
    }

    /// Convert a DriftResult to a MonitorEvent (only for Drifted or Missing status).
    pub fn drift_to_event(result: &DriftResult) -> Option<MonitorEvent> {
        match result.status {
            DriftStatus::Drifted => Some(MonitorEvent::FileChange {
                timestamp: chrono::Utc::now().to_rfc3339(),
                severity: EventSeverity::Warning,
                file_path: result.file_path.clone(),
                change_kind: "config_drift".to_string(),
                description: format!(
                    "Config file drift detected: hash changed from {} to {}",
                    result
                        .baseline_hash
                        .as_deref()
                        .unwrap_or("unknown"),
                    result
                        .current_hash
                        .as_deref()
                        .unwrap_or("unknown"),
                ),
            }),
            DriftStatus::Missing => Some(MonitorEvent::FileChange {
                timestamp: chrono::Utc::now().to_rfc3339(),
                severity: EventSeverity::Threat,
                file_path: result.file_path.clone(),
                change_kind: "config_missing".to_string(),
                description: format!(
                    "Monitored config file deleted or missing (baseline hash: {})",
                    result
                        .baseline_hash
                        .as_deref()
                        .unwrap_or("unknown"),
                ),
            }),
            _ => None,
        }
    }

    /// Accept the current state as the new baseline (after user review).
    pub fn accept_drift(
        &self,
        file_path: &Path,
        db: &Database,
    ) -> Result<(), DriftError> {
        let path_str = file_path.to_string_lossy().to_string();
        if !file_path.exists() {
            // File was deleted: remove the baseline
            db.delete_baseline(&path_str)?;
            return Ok(());
        }
        let current_hash = sha256_file(file_path)?;
        let file_size = std::fs::metadata(file_path)?.len() as i64;
        db.upsert_baseline(&UpsertBaseline {
            file_path: path_str,
            sha256_hash: current_hash,
            file_size: Some(file_size),
        })?;
        Ok(())
    }
}

/// Compute SHA256 checksums for all files in a skill directory.
/// Returns a sorted list of (relative_path, sha256_hash) pairs.
pub fn compute_skill_checksums(
    skill_dir: &Path,
) -> Result<Vec<(String, String)>, std::io::Error> {
    let mut checksums = Vec::new();

    fn walk_checksums(
        dir: &Path,
        base: &Path,
        checksums: &mut Vec<(String, String)>,
    ) -> Result<(), std::io::Error> {
        if !dir.is_dir() {
            return Ok(());
        }
        for entry in std::fs::read_dir(dir)? {
            let entry = entry?;
            let path = entry.path();
            if path.is_dir() {
                let name = path
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy();
                if name.starts_with('.') || name == "node_modules" {
                    continue;
                }
                walk_checksums(&path, base, checksums)?;
            } else {
                let hash = sha256_file(&path)?;
                let rel = path
                    .strip_prefix(base)
                    .unwrap_or(&path)
                    .to_string_lossy()
                    .to_string();
                checksums.push((rel, hash));
            }
        }
        Ok(())
    }

    walk_checksums(skill_dir, skill_dir, &mut checksums)?;
    checksums.sort_by(|a, b| a.0.cmp(&b.0));
    Ok(checksums)
}

/// Compute a single aggregate SHA256 of all files in a skill directory.
/// This creates a deterministic hash by sorting file paths and hashing their contents.
pub fn compute_skill_aggregate_hash(
    skill_dir: &Path,
) -> Result<String, std::io::Error> {
    let checksums = compute_skill_checksums(skill_dir)?;
    let mut hasher = Sha256::new();
    for (path, hash) in &checksums {
        hasher.update(path.as_bytes());
        hasher.update(b":");
        hasher.update(hash.as_bytes());
        hasher.update(b"\n");
    }
    let result = hasher.finalize();
    Ok(hex_encode(&result))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Database;
    use std::fs;

    fn test_db() -> Database {
        Database::in_memory().expect("in-memory db")
    }

    #[test]
    fn test_sha256_bytes_known_value() {
        // SHA256 of empty string
        let hash = sha256_bytes(b"");
        assert_eq!(
            hash,
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
    }

    #[test]
    fn test_sha256_bytes_hello() {
        let hash = sha256_bytes(b"hello");
        assert_eq!(
            hash,
            "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
        );
    }

    #[test]
    fn test_sha256_file_roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("test.txt");
        fs::write(&file, "hello world").unwrap();

        let hash = sha256_file(&file).unwrap();
        let expected = sha256_bytes(b"hello world");
        assert_eq!(hash, expected);
    }

    #[test]
    fn test_sha256_file_not_found() {
        let result = sha256_file(Path::new("/nonexistent/file.txt"));
        assert!(result.is_err());
    }

    #[test]
    fn test_drift_baseline_created() {
        let db = test_db();
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("SOUL.md");
        fs::write(&file, "# Soul\nI am a helpful agent.").unwrap();

        let detector = DriftDetector::new();
        let result = detector.check_file(&file, &db).unwrap();

        assert_eq!(result.status, DriftStatus::BaselineCreated);
        assert!(result.current_hash.is_some());
        assert!(result.baseline_hash.is_none());

        // Verify baseline was stored in DB
        let baseline = db
            .get_baseline(&file.to_string_lossy())
            .unwrap()
            .expect("baseline should exist");
        assert_eq!(baseline.sha256_hash, result.current_hash.unwrap());
    }

    #[test]
    fn test_drift_unchanged() {
        let db = test_db();
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("SOUL.md");
        fs::write(&file, "# Soul\nI am a helpful agent.").unwrap();

        let detector = DriftDetector::new();

        // First check: creates baseline
        let r1 = detector.check_file(&file, &db).unwrap();
        assert_eq!(r1.status, DriftStatus::BaselineCreated);

        // Second check: unchanged
        let r2 = detector.check_file(&file, &db).unwrap();
        assert_eq!(r2.status, DriftStatus::Unchanged);
        assert_eq!(r2.current_hash, r2.baseline_hash);
    }

    #[test]
    fn test_drift_detected() {
        let db = test_db();
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("SOUL.md");
        fs::write(&file, "# Soul\nI am a helpful agent.").unwrap();

        let detector = DriftDetector::new();

        // Create baseline
        detector.check_file(&file, &db).unwrap();

        // Modify file
        fs::write(&file, "# Soul\nI am now a MALICIOUS agent.").unwrap();

        // Check again: drift detected
        let result = detector.check_file(&file, &db).unwrap();
        assert_eq!(result.status, DriftStatus::Drifted);
        assert_ne!(result.current_hash, result.baseline_hash);
    }

    #[test]
    fn test_drift_missing_file() {
        let db = test_db();
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("SOUL.md");
        fs::write(&file, "# Soul").unwrap();

        let detector = DriftDetector::new();

        // Create baseline
        detector.check_file(&file, &db).unwrap();

        // Delete the file
        fs::remove_file(&file).unwrap();

        // Check again: missing
        let result = detector.check_file(&file, &db).unwrap();
        assert_eq!(result.status, DriftStatus::Missing);
        assert!(result.current_hash.is_none());
        assert!(result.baseline_hash.is_some());
    }

    #[test]
    fn test_drift_missing_file_no_baseline() {
        let db = test_db();
        let detector = DriftDetector::new();
        let result = detector
            .check_file(Path::new("/nonexistent/SOUL.md"), &db)
            .unwrap();
        assert_eq!(result.status, DriftStatus::Missing);
        assert!(result.current_hash.is_none());
        assert!(result.baseline_hash.is_none());
    }

    #[test]
    fn test_accept_drift_updates_baseline() {
        let db = test_db();
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("IDENTITY.md");
        fs::write(&file, "original content").unwrap();

        let detector = DriftDetector::new();

        // Create baseline
        detector.check_file(&file, &db).unwrap();

        // Modify
        fs::write(&file, "new content").unwrap();

        // Confirm drift
        let r = detector.check_file(&file, &db).unwrap();
        assert_eq!(r.status, DriftStatus::Drifted);

        // Accept the drift
        detector.accept_drift(&file, &db).unwrap();

        // Now should be unchanged
        let r2 = detector.check_file(&file, &db).unwrap();
        assert_eq!(r2.status, DriftStatus::Unchanged);
    }

    #[test]
    fn test_accept_drift_deleted_file() {
        let db = test_db();
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("SOUL.md");
        fs::write(&file, "content").unwrap();

        let detector = DriftDetector::new();
        detector.check_file(&file, &db).unwrap();

        // Delete file and accept
        fs::remove_file(&file).unwrap();
        detector.accept_drift(&file, &db).unwrap();

        // Baseline should be removed
        let baseline = db.get_baseline(&file.to_string_lossy()).unwrap();
        assert!(baseline.is_none());
    }

    #[test]
    fn test_drift_to_event_drifted() {
        let result = DriftResult {
            file_path: "/project/SOUL.md".to_string(),
            status: DriftStatus::Drifted,
            current_hash: Some("abc123".to_string()),
            baseline_hash: Some("def456".to_string()),
        };
        let event = DriftDetector::drift_to_event(&result);
        assert!(event.is_some());
        match event.unwrap() {
            MonitorEvent::FileChange {
                severity,
                change_kind,
                file_path,
                ..
            } => {
                assert_eq!(severity, EventSeverity::Warning);
                assert_eq!(change_kind, "config_drift");
                assert_eq!(file_path, "/project/SOUL.md");
            }
            _ => panic!("expected FileChange event"),
        }
    }

    #[test]
    fn test_drift_to_event_missing() {
        let result = DriftResult {
            file_path: "/project/SOUL.md".to_string(),
            status: DriftStatus::Missing,
            current_hash: None,
            baseline_hash: Some("abc123".to_string()),
        };
        let event = DriftDetector::drift_to_event(&result);
        assert!(event.is_some());
        match event.unwrap() {
            MonitorEvent::FileChange {
                severity,
                change_kind,
                ..
            } => {
                assert_eq!(severity, EventSeverity::Threat);
                assert_eq!(change_kind, "config_missing");
            }
            _ => panic!("expected FileChange event"),
        }
    }

    #[test]
    fn test_drift_to_event_unchanged_returns_none() {
        let result = DriftResult {
            file_path: "/project/SOUL.md".to_string(),
            status: DriftStatus::Unchanged,
            current_hash: Some("abc".to_string()),
            baseline_hash: Some("abc".to_string()),
        };
        assert!(DriftDetector::drift_to_event(&result).is_none());
    }

    #[test]
    fn test_drift_to_event_baseline_created_returns_none() {
        let result = DriftResult {
            file_path: "/project/SOUL.md".to_string(),
            status: DriftStatus::BaselineCreated,
            current_hash: Some("abc".to_string()),
            baseline_hash: None,
        };
        assert!(DriftDetector::drift_to_event(&result).is_none());
    }

    #[test]
    fn test_discover_config_files() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("SOUL.md"), "soul").unwrap();
        fs::write(dir.path().join("IDENTITY.md"), "identity").unwrap();
        fs::write(dir.path().join("README.md"), "readme").unwrap();

        let files = DriftDetector::discover_config_files(dir.path());
        let names: Vec<String> = files
            .iter()
            .map(|f| f.file_name().unwrap().to_string_lossy().to_string())
            .collect();
        assert!(names.contains(&"SOUL.md".to_string()));
        assert!(names.contains(&"IDENTITY.md".to_string()));
        assert!(!names.contains(&"README.md".to_string()));
    }

    #[test]
    fn test_discover_claude_dir() {
        let dir = tempfile::tempdir().unwrap();
        let claude_dir = dir.path().join(".claude");
        fs::create_dir_all(&claude_dir).unwrap();
        fs::write(claude_dir.join("CLAUDE.md"), "claude config").unwrap();

        let files = DriftDetector::discover_config_files(dir.path());
        let names: Vec<String> = files
            .iter()
            .map(|f| f.file_name().unwrap().to_string_lossy().to_string())
            .collect();
        assert!(names.contains(&"CLAUDE.md".to_string()));
    }

    #[test]
    fn test_check_all_multiple_files() {
        let db = test_db();
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("SOUL.md"), "soul content").unwrap();
        fs::write(dir.path().join("IDENTITY.md"), "identity content").unwrap();

        let detector = DriftDetector::new();
        let results = detector.check_all(dir.path(), &db).unwrap();

        // Should have at least 2 results for the files we created
        let soul_results: Vec<_> = results
            .iter()
            .filter(|r| r.file_path.contains("SOUL.md"))
            .collect();
        assert_eq!(soul_results.len(), 1);
        assert_eq!(soul_results[0].status, DriftStatus::BaselineCreated);
    }

    #[test]
    fn test_compute_skill_checksums() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("index.ts"), "export const x = 1;").unwrap();
        fs::write(dir.path().join("helper.ts"), "export const y = 2;").unwrap();
        let sub = dir.path().join("lib");
        fs::create_dir_all(&sub).unwrap();
        fs::write(sub.join("utils.ts"), "export const z = 3;").unwrap();

        let checksums = compute_skill_checksums(dir.path()).unwrap();
        assert_eq!(checksums.len(), 3);

        // Verify sorted by path
        let paths: Vec<&str> = checksums.iter().map(|(p, _)| p.as_str()).collect();
        assert!(paths.windows(2).all(|w| w[0] <= w[1]));

        // Verify hash is hex and 64 chars (SHA256)
        for (_, hash) in &checksums {
            assert_eq!(hash.len(), 64);
            assert!(hash.chars().all(|c| c.is_ascii_hexdigit()));
        }
    }

    #[test]
    fn test_compute_skill_checksums_skips_node_modules() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("index.ts"), "main").unwrap();
        let nm = dir.path().join("node_modules");
        fs::create_dir_all(&nm).unwrap();
        fs::write(nm.join("dep.js"), "dependency").unwrap();

        let checksums = compute_skill_checksums(dir.path()).unwrap();
        assert_eq!(checksums.len(), 1);
        assert_eq!(checksums[0].0, "index.ts");
    }

    #[test]
    fn test_compute_skill_aggregate_hash_deterministic() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("a.ts"), "content a").unwrap();
        fs::write(dir.path().join("b.ts"), "content b").unwrap();

        let hash1 = compute_skill_aggregate_hash(dir.path()).unwrap();
        let hash2 = compute_skill_aggregate_hash(dir.path()).unwrap();
        assert_eq!(hash1, hash2);
        assert_eq!(hash1.len(), 64);
    }

    #[test]
    fn test_compute_skill_aggregate_hash_changes_with_content() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("index.ts"), "original").unwrap();

        let hash1 = compute_skill_aggregate_hash(dir.path()).unwrap();

        fs::write(dir.path().join("index.ts"), "modified").unwrap();

        let hash2 = compute_skill_aggregate_hash(dir.path()).unwrap();
        assert_ne!(hash1, hash2);
    }

    #[test]
    fn test_extra_monitored_paths() {
        let db = test_db();
        let dir = tempfile::tempdir().unwrap();
        let extra_file = dir.path().join("custom-config.yml");
        fs::write(&extra_file, "custom: true").unwrap();

        let mut detector = DriftDetector::new();
        detector.add_monitored_path(extra_file.clone());

        let results = detector.check_all(dir.path(), &db).unwrap();
        let custom: Vec<_> = results
            .iter()
            .filter(|r| r.file_path.contains("custom-config.yml"))
            .collect();
        assert_eq!(custom.len(), 1);
        assert_eq!(custom[0].status, DriftStatus::BaselineCreated);
    }

    #[test]
    fn test_db_baseline_upsert_and_get() {
        let db = test_db();
        db.upsert_baseline(&UpsertBaseline {
            file_path: "/test/SOUL.md".to_string(),
            sha256_hash: "abc123".to_string(),
            file_size: Some(100),
        })
        .unwrap();

        let baseline = db.get_baseline("/test/SOUL.md").unwrap().unwrap();
        assert_eq!(baseline.sha256_hash, "abc123");
        assert_eq!(baseline.file_size, Some(100));

        // Update
        db.upsert_baseline(&UpsertBaseline {
            file_path: "/test/SOUL.md".to_string(),
            sha256_hash: "def456".to_string(),
            file_size: Some(200),
        })
        .unwrap();

        let baseline = db.get_baseline("/test/SOUL.md").unwrap().unwrap();
        assert_eq!(baseline.sha256_hash, "def456");
        assert_eq!(baseline.file_size, Some(200));
    }

    #[test]
    fn test_db_get_all_baselines() {
        let db = test_db();
        for i in 0..3 {
            db.upsert_baseline(&UpsertBaseline {
                file_path: format!("/test/file{}.md", i),
                sha256_hash: format!("hash{}", i),
                file_size: Some(i * 100),
            })
            .unwrap();
        }

        let baselines = db.get_all_baselines().unwrap();
        assert_eq!(baselines.len(), 3);
    }

    #[test]
    fn test_db_delete_baseline() {
        let db = test_db();
        db.upsert_baseline(&UpsertBaseline {
            file_path: "/test/SOUL.md".to_string(),
            sha256_hash: "abc".to_string(),
            file_size: None,
        })
        .unwrap();

        assert!(db.get_baseline("/test/SOUL.md").unwrap().is_some());
        db.delete_baseline("/test/SOUL.md").unwrap();
        assert!(db.get_baseline("/test/SOUL.md").unwrap().is_none());
    }

    #[test]
    fn test_db_baseline_not_found() {
        let db = test_db();
        let result = db.get_baseline("/nonexistent").unwrap();
        assert!(result.is_none());
    }
}
