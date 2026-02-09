use crate::db::LocalFinding;
use serde::{Deserialize, Serialize};
use thiserror::Error;
use tracing::{info, warn};
use url::Url;

#[derive(Error, Debug)]
pub enum SyncError {
    #[error("network error: {0}")]
    Network(#[from] reqwest::Error),
    #[error("websocket error: {0}")]
    WebSocket(String),
    #[error("auth error: not authenticated")]
    NotAuthenticated,
    #[error("server error: {status} {message}")]
    ServerError { status: u16, message: String },
    #[error("sync conflict: {0}")]
    Conflict(String),
}

/// Configuration for the cloud sync engine.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncConfig {
    /// Base URL of the ClawSec cloud API.
    pub api_base_url: String,
    /// WebSocket URL for real-time sync.
    pub ws_url: String,
    /// API key for authentication.
    pub api_key: Option<String>,
    /// JWT token for authentication.
    pub jwt_token: Option<String>,
    /// Sync interval in seconds (for periodic delta uploads).
    pub sync_interval_secs: u64,
    /// Whether auto-sync is enabled.
    pub auto_sync: bool,
    /// Maximum batch size for delta uploads.
    pub batch_size: usize,
}

impl Default for SyncConfig {
    fn default() -> Self {
        SyncConfig {
            api_base_url: "https://api.clawsec.dev".to_string(),
            ws_url: "wss://api.clawsec.dev/ws".to_string(),
            api_key: None,
            jwt_token: None,
            sync_interval_secs: 60,
            auto_sync: true,
            batch_size: 100,
        }
    }
}

/// Status of a sync operation.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncStatus {
    pub last_sync_at: Option<String>,
    pub pending_count: u64,
    pub is_connected: bool,
    pub is_syncing: bool,
}

/// Payload for uploading findings to the cloud API.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FindingUploadPayload {
    pub findings: Vec<FindingUploadItem>,
    pub source: String,
    pub agent_id: String,
}

/// A single finding in the upload payload.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FindingUploadItem {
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
}

impl From<&LocalFinding> for FindingUploadItem {
    fn from(f: &LocalFinding) -> Self {
        FindingUploadItem {
            id: f.id.clone(),
            scan_id: f.scan_id.clone(),
            source: format!("desktop-{}", f.source),
            engine: f.engine.clone(),
            rule_id: f.rule_id.clone(),
            severity: f.severity.clone(),
            file_path: f.file_path.clone(),
            line_number: f.line_number,
            title: f.title.clone(),
            description: f.description.clone(),
        }
    }
}

/// Response from the cloud API after uploading findings.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncResponse {
    pub synced_ids: Vec<String>,
    pub errors: Vec<SyncItemError>,
}

/// Error for a specific finding that failed to sync.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncItemError {
    pub id: String,
    pub error: String,
}

/// The cloud sync engine for delta-uploading findings.
pub struct SyncEngine {
    config: SyncConfig,
    client: reqwest::Client,
    is_connected: bool,
}

impl SyncEngine {
    pub fn new(config: Option<SyncConfig>) -> Self {
        let config = config.unwrap_or_default();
        let client = reqwest::Client::builder()
            .user_agent("clawsec-guard/0.1.0")
            .build()
            .expect("failed to build HTTP client");

        SyncEngine {
            config,
            client,
            is_connected: false,
        }
    }

    /// Upload unsynced findings to the cloud API.
    pub async fn upload_findings(
        &self,
        findings: &[LocalFinding],
    ) -> Result<SyncResponse, SyncError> {
        if self.config.api_key.is_none() && self.config.jwt_token.is_none() {
            return Err(SyncError::NotAuthenticated);
        }

        let items: Vec<FindingUploadItem> = findings.iter().map(FindingUploadItem::from).collect();

        let payload = FindingUploadPayload {
            findings: items,
            source: "desktop-agent".to_string(),
            agent_id: self.get_agent_id(),
        };

        let url = format!("{}/api/v1/desktop/sync", self.config.api_base_url);

        let mut request = self.client.post(&url).json(&payload);

        if let Some(ref key) = self.config.api_key {
            request = request.header("X-API-Key", key);
        } else if let Some(ref token) = self.config.jwt_token {
            request = request.bearer_auth(token);
        }

        let response = request.send().await?;
        let status = response.status().as_u16();

        if status >= 400 {
            let body = response.text().await.unwrap_or_default();
            return Err(SyncError::ServerError {
                status,
                message: body,
            });
        }

        let sync_response: SyncResponse = response.json().await?;
        info!("synced {} findings", sync_response.synced_ids.len());
        Ok(sync_response)
    }

    /// Establish a WebSocket connection for real-time sync.
    pub async fn connect_ws(&mut self) -> Result<(), SyncError> {
        // TODO: Implement WebSocket connection
        //
        // Use tokio_tungstenite to connect to self.config.ws_url
        // Send auth message with API key or JWT
        // Listen for incoming sync events (rule updates, remote dismissals)
        // Emit events to the Tauri frontend via app handle
        //
        // Handle reconnection with exponential backoff
        self.is_connected = false;
        warn!("WebSocket connection not yet implemented");
        Ok(())
    }

    /// Get the current sync status.
    pub fn status(&self, pending_count: u64) -> SyncStatus {
        SyncStatus {
            last_sync_at: None, // TODO: Track last sync time
            pending_count,
            is_connected: self.is_connected,
            is_syncing: false,
        }
    }

    /// Set the API key for authentication.
    pub fn set_api_key(&mut self, key: String) {
        self.config.api_key = Some(key);
    }

    /// Set the JWT token for authentication.
    pub fn set_jwt_token(&mut self, token: String) {
        self.config.jwt_token = Some(token);
    }

    /// Get a stable agent identifier for this desktop installation.
    fn get_agent_id(&self) -> String {
        // TODO: Generate and persist a unique agent ID
        // Use machine fingerprint or random UUID stored in DB
        "desktop-agent-default".to_string()
    }

    /// Get the current configuration.
    pub fn config(&self) -> &SyncConfig {
        &self.config
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_finding_upload_item_from_local() {
        let local = LocalFinding {
            id: "f-1".to_string(),
            scan_id: Some("s-1".to_string()),
            source: "watcher".to_string(),
            engine: "semgrep".to_string(),
            rule_id: "xss".to_string(),
            severity: "high".to_string(),
            file_path: "app.ts".to_string(),
            line_number: Some(10),
            title: "XSS".to_string(),
            description: Some("found xss".to_string()),
            synced_at: None,
            dismissed: false,
        };

        let item = FindingUploadItem::from(&local);
        assert_eq!(item.source, "desktop-watcher");
        assert_eq!(item.id, "f-1");
    }

    #[test]
    fn test_default_config() {
        let config = SyncConfig::default();
        assert!(config.api_key.is_none());
        assert!(config.auto_sync);
        assert_eq!(config.batch_size, 100);
    }

    #[test]
    fn test_sync_status() {
        let engine = SyncEngine::new(None);
        let status = engine.status(5);
        assert_eq!(status.pending_count, 5);
        assert!(!status.is_connected);
    }
}
