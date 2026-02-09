use crate::db::RuleVersion;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use thiserror::Error;
use tracing::{info, warn};

#[derive(Error, Debug)]
pub enum RulesError {
    #[error("network error: {0}")]
    Network(#[from] reqwest::Error),
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
    #[error("json error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("no rules available")]
    NoRulesAvailable,
    #[error("rule not found: {0}")]
    RuleNotFound(String),
}

/// A rule manifest entry from the cloud API.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuleManifestEntry {
    pub rule_id: String,
    pub version: String,
    pub checksum: String,
    pub category: RuleCategory,
    pub description: String,
}

/// Categories of security rules.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum RuleCategory {
    /// Anthropic zero-day detection patterns.
    AnthropicZeroDay,
    /// OWASP Top 10 patterns.
    OwaspTop10,
    /// Agent-specific security (OpenClaw patterns).
    AgentSecurity,
    /// Dependency/supply chain patterns.
    SupplyChain,
    /// Secret detection patterns.
    SecretDetection,
    /// Custom user-defined rules.
    Custom,
}

/// Response from the cloud rule update API.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuleUpdateResponse {
    pub rules: Vec<RuleUpdateItem>,
    pub manifest_version: String,
}

/// A single rule in an update response.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuleUpdateItem {
    pub rule_id: String,
    pub version: String,
    pub content: String,
    pub checksum: String,
    pub category: RuleCategory,
}

/// Configuration for the rule update manager.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RulesConfig {
    /// Cloud API base URL for rule downloads.
    pub api_base_url: String,
    /// API key for authentication.
    pub api_key: Option<String>,
    /// Local directory for cached rules.
    pub rules_cache_dir: PathBuf,
    /// Whether to auto-update rules.
    pub auto_update: bool,
    /// Update check interval in seconds.
    pub update_interval_secs: u64,
    /// Pinned rule version (None = latest).
    pub pinned_version: Option<String>,
}

impl Default for RulesConfig {
    fn default() -> Self {
        RulesConfig {
            api_base_url: "https://api.clawsec.dev".to_string(),
            api_key: None,
            rules_cache_dir: default_rules_dir(),
            auto_update: true,
            update_interval_secs: 3600, // 1 hour
            pinned_version: None,
        }
    }
}

/// Returns the default rules cache directory.
fn default_rules_dir() -> PathBuf {
    #[cfg(target_os = "macos")]
    {
        let home = std::env::var("HOME").unwrap_or_else(|_| "/tmp".to_string());
        PathBuf::from(home).join("Library/Application Support/com.clawsec.guard/rules")
    }
    #[cfg(target_os = "linux")]
    {
        let dir = std::env::var("XDG_DATA_HOME").unwrap_or_else(|_| {
            let home = std::env::var("HOME").unwrap_or_else(|_| "/tmp".to_string());
            format!("{home}/.local/share")
        });
        PathBuf::from(dir).join("com.clawsec.guard/rules")
    }
    #[cfg(target_os = "windows")]
    {
        let dir = std::env::var("APPDATA").unwrap_or_else(|_| "C:\\".to_string());
        PathBuf::from(dir).join("com.clawsec.guard\\rules")
    }
}

/// The rule update manager that pulls rules from the cloud and manages offline fallback.
pub struct RuleManager {
    config: RulesConfig,
    client: reqwest::Client,
}

impl RuleManager {
    pub fn new(config: Option<RulesConfig>) -> Self {
        let config = config.unwrap_or_default();
        let client = reqwest::Client::builder()
            .user_agent("clawsec-guard/0.1.0")
            .build()
            .expect("failed to build HTTP client");

        RuleManager { config, client }
    }

    /// Check for rule updates and download any new/modified rules.
    /// Returns the list of updated rule versions to persist in the database.
    pub async fn check_for_updates(
        &self,
        current_rules: &[RuleVersion],
    ) -> Result<Vec<RuleVersion>, RulesError> {
        // Build a map of current rule versions for delta comparison
        let current_versions: std::collections::HashMap<&str, &str> = current_rules
            .iter()
            .map(|r| (r.rule_id.as_str(), r.version.as_str()))
            .collect();

        let url = format!("{}/api/v1/rules/updates", self.config.api_base_url);

        let mut request = self.client.get(&url);
        if let Some(ref key) = self.config.api_key {
            request = request.header("X-API-Key", key);
        }
        if let Some(ref pinned) = self.config.pinned_version {
            request = request.query(&[("version", pinned.as_str())]);
        }

        // TODO: Send current rule versions for delta calculation
        // For now, fetch all rules
        let response = request.send().await?;

        if !response.status().is_success() {
            warn!("rule update check failed: {}", response.status());
            return self.load_cached_rules();
        }

        let update_response: RuleUpdateResponse = response.json().await?;

        let mut updated_rules = Vec::new();
        for item in update_response.rules {
            // Only include rules that are new or have a different version
            let needs_update = current_versions
                .get(item.rule_id.as_str())
                .map(|v| *v != item.version)
                .unwrap_or(true);

            if needs_update {
                // Cache to disk
                self.cache_rule(&item)?;

                updated_rules.push(RuleVersion {
                    rule_id: item.rule_id,
                    version: item.version,
                    content: item.content,
                    updated_at: Some(chrono::Utc::now().to_rfc3339()),
                });
            }
        }

        info!("updated {} rules", updated_rules.len());
        Ok(updated_rules)
    }

    /// Load rules from the local cache (offline fallback).
    pub fn load_cached_rules(&self) -> Result<Vec<RuleVersion>, RulesError> {
        let mut rules = Vec::new();

        if !self.config.rules_cache_dir.exists() {
            return Ok(rules);
        }

        // TODO: Read cached rule files from disk
        //
        // For each .yml or .yaml file in rules_cache_dir:
        //   - Parse rule_id and version from filename or YAML frontmatter
        //   - Read content
        //   - Build RuleVersion
        Ok(rules)
    }

    /// Cache a rule to the local filesystem.
    fn cache_rule(&self, rule: &RuleUpdateItem) -> Result<(), RulesError> {
        std::fs::create_dir_all(&self.config.rules_cache_dir)?;
        let path = self
            .config
            .rules_cache_dir
            .join(format!("{}.yml", rule.rule_id));
        std::fs::write(&path, &rule.content)?;
        info!("cached rule: {} v{}", rule.rule_id, rule.version);
        Ok(())
    }

    /// Get the path to the rules cache directory for use with the scanner.
    pub fn rules_dir(&self) -> &Path {
        &self.config.rules_cache_dir
    }

    /// Get the current configuration.
    pub fn config(&self) -> &RulesConfig {
        &self.config
    }

    /// Set the API key.
    pub fn set_api_key(&mut self, key: String) {
        self.config.api_key = Some(key);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_default_config() {
        let config = RulesConfig::default();
        assert!(config.auto_update);
        assert_eq!(config.update_interval_secs, 3600);
        assert!(config.pinned_version.is_none());
    }

    #[test]
    fn test_rule_category_serde() {
        let json = serde_json::to_string(&RuleCategory::AnthropicZeroDay).unwrap();
        assert_eq!(json, "\"anthropic_zero_day\"");

        let parsed: RuleCategory = serde_json::from_str("\"owasp_top_10\"").unwrap();
        assert_eq!(parsed, RuleCategory::OwaspTop10);
    }

    #[test]
    fn test_load_cached_rules_empty_dir() {
        let config = RulesConfig {
            rules_cache_dir: PathBuf::from("/nonexistent/rules/dir"),
            ..Default::default()
        };
        let manager = RuleManager::new(Some(config));
        let rules = manager.load_cached_rules().unwrap();
        assert!(rules.is_empty());
    }
}
