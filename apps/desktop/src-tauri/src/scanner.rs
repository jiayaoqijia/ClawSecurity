use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use thiserror::Error;
use tracing::{info, warn};

#[derive(Error, Debug)]
pub enum ScannerError {
    #[error("semgrep not found in PATH")]
    SemgrepNotFound,
    #[error("scan failed: {0}")]
    ScanFailed(String),
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
    #[error("json parse error: {0}")]
    JsonParse(#[from] serde_json::Error),
    #[error("scan timed out after {0}s")]
    Timeout(u64),
}

/// A single finding from Semgrep JSON output.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SemgrepFinding {
    pub check_id: String,
    pub path: String,
    pub start: SemgrepLocation,
    pub end: SemgrepLocation,
    pub extra: SemgrepExtra,
}

/// Location in a file.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SemgrepLocation {
    pub line: u32,
    pub col: u32,
}

/// Additional Semgrep finding metadata.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SemgrepExtra {
    pub message: String,
    pub severity: String,
    pub metadata: Option<serde_json::Value>,
    pub lines: Option<String>,
}

/// Top-level Semgrep JSON output.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SemgrepOutput {
    pub results: Vec<SemgrepFinding>,
    pub errors: Vec<serde_json::Value>,
}

/// Configuration for the local scan engine.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanConfig {
    /// Path to the semgrep binary (or "semgrep" for PATH lookup).
    pub semgrep_path: String,
    /// Directories containing custom rule files.
    pub custom_rules_dirs: Vec<PathBuf>,
    /// Built-in rule packs to use (e.g., "p/security-audit").
    pub rule_packs: Vec<String>,
    /// Timeout per scan in seconds.
    pub timeout_secs: u64,
    /// Maximum number of findings to return.
    pub max_findings: usize,
}

impl Default for ScanConfig {
    fn default() -> Self {
        ScanConfig {
            semgrep_path: "semgrep".to_string(),
            custom_rules_dirs: vec![],
            rule_packs: vec!["p/security-audit".to_string()],
            timeout_secs: 120,
            max_findings: 500,
        }
    }
}

/// Result of a local scan operation.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanResult {
    pub target: String,
    pub findings: Vec<SemgrepFinding>,
    pub errors: Vec<String>,
    pub duration_ms: u64,
}

/// The local scan engine that shells out to bundled Semgrep.
pub struct Scanner {
    config: ScanConfig,
}

impl Scanner {
    pub fn new(config: ScanConfig) -> Self {
        Scanner { config }
    }

    /// Check if semgrep is available by running `semgrep --version`.
    pub fn check_semgrep(&self) -> Result<String, ScannerError> {
        let output = std::process::Command::new(&self.config.semgrep_path)
            .arg("--version")
            .output()
            .map_err(|_| ScannerError::SemgrepNotFound)?;

        if !output.status.success() {
            return Err(ScannerError::SemgrepNotFound);
        }

        let version = String::from_utf8_lossy(&output.stdout).trim().to_string();
        Ok(version)
    }

    /// Scan a single file with custom rules.
    pub async fn scan_file(&self, file_path: &Path) -> Result<ScanResult, ScannerError> {
        self.scan_target(&file_path.to_string_lossy()).await
    }

    /// Scan a directory with custom rules.
    pub async fn scan_directory(&self, dir_path: &Path) -> Result<ScanResult, ScannerError> {
        self.scan_target(&dir_path.to_string_lossy()).await
    }

    /// Run semgrep against a target path.
    async fn scan_target(&self, target: &str) -> Result<ScanResult, ScannerError> {
        let start = std::time::Instant::now();
        let args = self.build_args(target);
        let timeout_duration = std::time::Duration::from_secs(self.config.timeout_secs);

        let child = tokio::process::Command::new(&self.config.semgrep_path)
            .args(&args)
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::piped())
            .spawn()
            .map_err(|_| ScannerError::SemgrepNotFound)?;

        let output = match tokio::time::timeout(timeout_duration, child.wait_with_output()).await {
            Ok(result) => result?,
            Err(_) => return Err(ScannerError::Timeout(self.config.timeout_secs)),
        };

        let duration = start.elapsed();

        // Semgrep returns exit code 1 when findings are present, which is not an error.
        // Exit code 2+ indicates actual failures.
        if !output.status.success() && output.status.code() != Some(1) {
            let stderr = String::from_utf8_lossy(&output.stderr);
            return Err(ScannerError::ScanFailed(stderr.to_string()));
        }

        let stdout = &output.stdout;
        let semgrep_output: SemgrepOutput = serde_json::from_slice(stdout)?;

        let mut findings = semgrep_output.results;
        findings.truncate(self.config.max_findings);

        let errors: Vec<String> = semgrep_output
            .errors
            .iter()
            .filter_map(|e| e.get("message").and_then(|m| m.as_str()).map(String::from))
            .collect();

        Ok(ScanResult {
            target: target.to_string(),
            findings,
            errors,
            duration_ms: duration.as_millis() as u64,
        })
    }

    /// Build the semgrep command arguments.
    fn build_args(&self, target: &str) -> Vec<String> {
        let mut args = vec![
            "--json".to_string(),
            "--timeout".to_string(),
            self.config.timeout_secs.to_string(),
        ];

        for dir in &self.config.custom_rules_dirs {
            args.push("--config".to_string());
            args.push(dir.to_string_lossy().to_string());
        }

        for pack in &self.config.rule_packs {
            args.push("--config".to_string());
            args.push(pack.clone());
        }

        args.push(target.to_string());
        args
    }

    /// Get the current configuration.
    pub fn config(&self) -> &ScanConfig {
        &self.config
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_build_args() {
        let config = ScanConfig {
            semgrep_path: "semgrep".to_string(),
            custom_rules_dirs: vec![PathBuf::from("/rules/custom")],
            rule_packs: vec!["p/security-audit".to_string()],
            timeout_secs: 60,
            max_findings: 100,
        };
        let scanner = Scanner::new(config);
        let args = scanner.build_args("/src/app.ts");

        assert!(args.contains(&"--json".to_string()));
        assert!(args.contains(&"--timeout".to_string()));
        assert!(args.contains(&"60".to_string()));
        assert!(args.contains(&"--config".to_string()));
        assert!(args.contains(&"/rules/custom".to_string()));
        assert!(args.contains(&"p/security-audit".to_string()));
        assert!(args.contains(&"/src/app.ts".to_string()));
    }

    #[test]
    fn test_default_config() {
        let config = ScanConfig::default();
        assert_eq!(config.semgrep_path, "semgrep");
        assert_eq!(config.timeout_secs, 120);
        assert_eq!(config.max_findings, 500);
        assert!(!config.rule_packs.is_empty());
    }
}
