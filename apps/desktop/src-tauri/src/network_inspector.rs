use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::IpAddr;
use thiserror::Error;
use tracing::{info, warn};

#[derive(Error, Debug)]
pub enum NetworkError {
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
    #[error("inspection not available on this platform")]
    Unsupported,
    #[error("permission denied for network monitoring")]
    PermissionDenied,
}

/// An observed outbound network connection.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OutboundConnection {
    pub pid: u32,
    pub process_name: String,
    pub local_addr: String,
    pub local_port: u16,
    pub remote_addr: String,
    pub remote_port: u16,
    pub protocol: ConnectionProtocol,
    pub state: ConnectionState,
    pub bytes_sent: Option<u64>,
    pub bytes_received: Option<u64>,
    pub timestamp: String,
}

/// Network protocol type.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ConnectionProtocol {
    Tcp,
    Udp,
    Tls,
}

/// TCP connection state.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ConnectionState {
    Established,
    SynSent,
    SynReceived,
    FinWait,
    CloseWait,
    Closed,
    Listen,
    Unknown,
}

/// A network anomaly detected by the inspector.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetworkAnomaly {
    pub kind: AnomalyKind,
    pub pid: u32,
    pub process_name: String,
    pub remote_addr: String,
    pub description: String,
    pub risk_score: f64,
}

/// Types of network anomalies detected.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AnomalyKind {
    /// Regular periodic connections suggesting C2 communication.
    Beaconing,
    /// Unusually large outbound data transfer.
    LargeUpload,
    /// DNS tunneling patterns (long subdomain queries, high entropy).
    DnsTunneling,
    /// Connection to known-bad IP or domain.
    BadReputation,
    /// Unusual port usage.
    UnusualPort,
}

/// Configuration for the network inspector.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetworkInspectorConfig {
    /// PIDs to monitor (empty = all agent-spawned processes).
    pub tracked_pids: Vec<u32>,
    /// Bytes threshold to flag a large upload.
    pub large_upload_threshold_bytes: u64,
    /// Number of periodic connections before flagging beaconing.
    pub beaconing_min_count: u32,
    /// Time window (seconds) for beaconing detection.
    pub beaconing_window_secs: u64,
    /// Allowlisted domains that should not trigger alerts.
    pub allowlisted_domains: Vec<String>,
    /// Polling interval in milliseconds.
    pub poll_interval_ms: u64,
}

impl Default for NetworkInspectorConfig {
    fn default() -> Self {
        NetworkInspectorConfig {
            tracked_pids: vec![],
            large_upload_threshold_bytes: 10 * 1024 * 1024, // 10 MB
            beaconing_min_count: 5,
            beaconing_window_secs: 300, // 5 minutes
            allowlisted_domains: vec![
                "api.anthropic.com".to_string(),
                "api.openai.com".to_string(),
                "registry.npmjs.org".to_string(),
                "pypi.org".to_string(),
                "crates.io".to_string(),
                "github.com".to_string(),
                "api.clawsec.dev".to_string(),
            ],
            poll_interval_ms: 5000,
        }
    }
}

/// Tracks connection history for beaconing detection.
struct ConnectionHistory {
    /// remote_addr -> list of connection timestamps (seconds since epoch).
    connections: HashMap<String, Vec<u64>>,
    /// remote_addr -> cumulative bytes sent.
    bytes_sent: HashMap<String, u64>,
}

impl ConnectionHistory {
    fn new() -> Self {
        ConnectionHistory {
            connections: HashMap::new(),
            bytes_sent: HashMap::new(),
        }
    }
}

/// The network inspector that monitors outbound connections.
pub struct NetworkInspector {
    config: NetworkInspectorConfig,
    history: ConnectionHistory,
}

impl NetworkInspector {
    pub fn new(config: NetworkInspectorConfig) -> Self {
        NetworkInspector {
            config,
            history: ConnectionHistory::new(),
        }
    }

    /// Get current outbound connections for tracked PIDs.
    pub fn list_connections(&self) -> Result<Vec<OutboundConnection>, NetworkError> {
        let tcp_entries = crate::proc_linux::get_tcp_connections()
            .map_err(|e| NetworkError::Io(std::io::Error::new(std::io::ErrorKind::Other, e.to_string())))?;

        let now = chrono::Utc::now().to_rfc3339();
        let mut connections = Vec::new();

        for entry in &tcp_entries {
            // Skip listening sockets and localhost
            if entry.state == 0x0A || entry.remote_addr == "0.0.0.0" || entry.remote_addr == "127.0.0.1" {
                continue;
            }

            // Map inode to PID
            let pid = crate::proc_linux::map_inode_to_pid(entry.inode).unwrap_or(0);

            // Filter by tracked PIDs if configured
            if !self.config.tracked_pids.is_empty() && !self.config.tracked_pids.contains(&pid) {
                continue;
            }

            let process_name = crate::proc_linux::get_cmdline(pid)
                .unwrap_or_else(|_| "unknown".to_string());

            let state = match entry.state {
                0x01 => ConnectionState::Established,
                0x02 => ConnectionState::SynSent,
                0x03 => ConnectionState::SynReceived,
                0x04 => ConnectionState::FinWait,
                0x08 => ConnectionState::CloseWait,
                0x07 => ConnectionState::Closed,
                0x0A => ConnectionState::Listen,
                _ => ConnectionState::Unknown,
            };

            connections.push(OutboundConnection {
                pid,
                process_name,
                local_addr: entry.local_addr.clone(),
                local_port: entry.local_port,
                remote_addr: entry.remote_addr.clone(),
                remote_port: entry.remote_port,
                protocol: ConnectionProtocol::Tcp,
                state,
                bytes_sent: None,
                bytes_received: None,
                timestamp: now.clone(),
            });
        }

        Ok(connections)
    }

    /// Detect anomalies in current and historical connections.
    pub fn detect_anomalies(
        &mut self,
        connections: &[OutboundConnection],
    ) -> Vec<NetworkAnomaly> {
        let mut anomalies = Vec::new();

        for conn in connections {
            // Skip allowlisted domains
            if self.is_allowlisted(&conn.remote_addr) {
                continue;
            }

            // Check for large uploads
            if let Some(bytes) = conn.bytes_sent {
                let total = self
                    .history
                    .bytes_sent
                    .entry(conn.remote_addr.clone())
                    .or_insert(0);
                *total += bytes;

                if *total >= self.config.large_upload_threshold_bytes {
                    anomalies.push(NetworkAnomaly {
                        kind: AnomalyKind::LargeUpload,
                        pid: conn.pid,
                        process_name: conn.process_name.clone(),
                        remote_addr: conn.remote_addr.clone(),
                        description: format!(
                            "Large upload detected: {} bytes to {}",
                            total, conn.remote_addr
                        ),
                        risk_score: 0.7,
                    });
                }
            }

            // Track for beaconing detection
            let now = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs();

            let timestamps = self
                .history
                .connections
                .entry(conn.remote_addr.clone())
                .or_default();
            timestamps.push(now);

            // Prune old entries outside the window
            let cutoff = now.saturating_sub(self.config.beaconing_window_secs);
            timestamps.retain(|t| *t >= cutoff);

            if timestamps.len() >= self.config.beaconing_min_count as usize {
                if Self::detect_periodicity(timestamps) {
                    anomalies.push(NetworkAnomaly {
                        kind: AnomalyKind::Beaconing,
                        pid: conn.pid,
                        process_name: conn.process_name.clone(),
                        remote_addr: conn.remote_addr.clone(),
                        description: format!(
                            "Periodic beaconing detected: {} connections in {} seconds to {}",
                            timestamps.len(),
                            self.config.beaconing_window_secs,
                            conn.remote_addr
                        ),
                        risk_score: 0.8,
                    });
                }
            }

            // Check for unusual ports
            if Self::is_unusual_port(conn.remote_port) {
                anomalies.push(NetworkAnomaly {
                    kind: AnomalyKind::UnusualPort,
                    pid: conn.pid,
                    process_name: conn.process_name.clone(),
                    remote_addr: conn.remote_addr.clone(),
                    description: format!(
                        "Connection on unusual port {} to {}",
                        conn.remote_port, conn.remote_addr
                    ),
                    risk_score: 0.4,
                });
            }
        }

        anomalies
    }

    /// Check if a remote address is in the allowlist.
    fn is_allowlisted(&self, addr: &str) -> bool {
        self.config
            .allowlisted_domains
            .iter()
            .any(|d| addr.contains(d))
    }

    /// Detect periodic patterns in timestamps (suggests C2 beaconing).
    fn detect_periodicity(timestamps: &[u64]) -> bool {
        if timestamps.len() < 3 {
            return false;
        }

        // Calculate intervals between consecutive connections
        let mut intervals: Vec<u64> = timestamps
            .windows(2)
            .map(|w| w[1].saturating_sub(w[0]))
            .collect();

        if intervals.is_empty() {
            return false;
        }

        // Check if intervals are roughly uniform (low coefficient of variation)
        let mean = intervals.iter().sum::<u64>() as f64 / intervals.len() as f64;
        if mean == 0.0 {
            return false;
        }

        let variance = intervals
            .iter()
            .map(|i| (*i as f64 - mean).powi(2))
            .sum::<f64>()
            / intervals.len() as f64;
        let cv = variance.sqrt() / mean;

        // CV < 0.3 suggests periodic behavior
        cv < 0.3
    }

    /// Check if a port is unusual (not standard web/API ports).
    fn is_unusual_port(port: u16) -> bool {
        !matches!(
            port,
            80 | 443 | 8080 | 8443 | 3000 | 3001 | 5432 | 6379 | 27017 | 22 | 53
        )
    }

    /// Get the current configuration.
    pub fn config(&self) -> &NetworkInspectorConfig {
        &self.config
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_unusual_port_detection() {
        assert!(!NetworkInspector::is_unusual_port(443));
        assert!(!NetworkInspector::is_unusual_port(80));
        assert!(!NetworkInspector::is_unusual_port(22));
        assert!(NetworkInspector::is_unusual_port(4444));
        assert!(NetworkInspector::is_unusual_port(31337));
    }

    #[test]
    fn test_periodicity_detection() {
        // Regular intervals: beaconing
        let timestamps = vec![100, 160, 220, 280, 340];
        assert!(NetworkInspector::detect_periodicity(&timestamps));

        // Irregular intervals: not beaconing
        let timestamps = vec![100, 105, 300, 301, 800];
        assert!(!NetworkInspector::detect_periodicity(&timestamps));
    }

    #[test]
    fn test_too_few_timestamps_not_periodic() {
        let timestamps = vec![100, 200];
        assert!(!NetworkInspector::detect_periodicity(&timestamps));
    }

    #[test]
    fn test_default_allowlist() {
        let config = NetworkInspectorConfig::default();
        let inspector = NetworkInspector::new(config);
        assert!(inspector.is_allowlisted("api.anthropic.com"));
        assert!(inspector.is_allowlisted("registry.npmjs.org"));
        assert!(!inspector.is_allowlisted("evil.example.com"));
    }
}
