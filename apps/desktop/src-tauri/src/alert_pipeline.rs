use crate::event_bus::{EventSeverity, MonitorEvent};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::Instant;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum AlertAction {
    LogOnly,
    Notify,
    Suspend,
    Kill,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Alert {
    pub id: String,
    pub event_type: String,
    pub severity: EventSeverity,
    pub source: String,
    pub title: String,
    pub description: String,
    pub pid: Option<u32>,
    pub process_name: Option<String>,
    pub file_path: Option<String>,
    pub remote_addr: Option<String>,
    pub risk_score: f64,
    pub action_taken: AlertAction,
    pub acknowledged: bool,
    pub created_at: String,
}

pub struct AlertPipeline {
    /// Dedup map: key -> last seen time
    dedup_cache: HashMap<String, Instant>,
    /// Dedup window in seconds
    dedup_window_secs: u64,
}

impl AlertPipeline {
    pub fn new() -> Self {
        Self {
            dedup_cache: HashMap::new(),
            dedup_window_secs: 300,
        }
    }

    /// Process a monitor event and potentially create an alert.
    /// Returns Some(Alert) if the event warrants an alert (not deduped).
    pub fn process_event(&mut self, event: &MonitorEvent) -> Option<Alert> {
        let key = Self::dedup_key(event);
        let now = Instant::now();

        if let Some(last_seen) = self.dedup_cache.get(&key) {
            if now.duration_since(*last_seen).as_secs() < self.dedup_window_secs {
                return None;
            }
        }

        let alert = Self::event_to_alert(event);
        self.dedup_cache.insert(key, now);
        Some(alert)
    }

    /// Determine what action to take based on severity.
    pub fn determine_action(severity: &EventSeverity) -> AlertAction {
        match severity {
            EventSeverity::Info => AlertAction::LogOnly,
            EventSeverity::Warning => AlertAction::Notify,
            EventSeverity::Threat => AlertAction::Suspend,
            EventSeverity::Critical => AlertAction::Kill,
        }
    }

    /// Generate a dedup key from an event.
    fn dedup_key(event: &MonitorEvent) -> String {
        match event {
            MonitorEvent::FileChange {
                file_path,
                change_kind,
                ..
            } => format!("file_change:{}:{}", file_path, change_kind),
            MonitorEvent::ProcessRisk {
                pid, process_name, ..
            } => format!("process_risk:{}:{}", pid, process_name),
            MonitorEvent::NetworkAnomaly {
                pid,
                remote_addr,
                anomaly_kind,
                ..
            } => format!("network_anomaly:{}:{}:{}", pid, remote_addr, anomaly_kind),
            MonitorEvent::SecretLeak {
                pattern_id, source, ..
            } => format!("secret_leak:{}:{}", pattern_id, source),
            MonitorEvent::OutputThreat {
                pid, threat_type, ..
            } => format!("output_threat:{}:{}", pid, threat_type),
            MonitorEvent::ScanFinding {
                rule_id,
                file_path,
                line_number,
                ..
            } => format!("scan_finding:{}:{}:{}", rule_id, file_path, line_number),
        }
    }

    /// Create an Alert from a MonitorEvent.
    fn event_to_alert(event: &MonitorEvent) -> Alert {
        let id = uuid::Uuid::new_v4().to_string();
        let created_at = chrono::Utc::now().to_rfc3339();

        match event {
            MonitorEvent::FileChange {
                severity,
                file_path,
                change_kind,
                description,
                ..
            } => Alert {
                id,
                event_type: "file_change".to_string(),
                severity: severity.clone(),
                source: file_path.clone(),
                title: format!("File {}: {}", change_kind, file_path),
                description: description.clone(),
                pid: None,
                process_name: None,
                file_path: Some(file_path.clone()),
                remote_addr: None,
                risk_score: 0.0,
                action_taken: Self::determine_action(severity),
                acknowledged: false,
                created_at,
            },
            MonitorEvent::ProcessRisk {
                severity,
                pid,
                process_name,
                risk_score,
                description,
                ..
            } => Alert {
                id,
                event_type: "process_risk".to_string(),
                severity: severity.clone(),
                source: format!("pid:{}", pid),
                title: format!("Risky process: {} (pid {})", process_name, pid),
                description: description.clone(),
                pid: Some(*pid),
                process_name: Some(process_name.clone()),
                file_path: None,
                remote_addr: None,
                risk_score: *risk_score,
                action_taken: Self::determine_action(severity),
                acknowledged: false,
                created_at,
            },
            MonitorEvent::NetworkAnomaly {
                severity,
                pid,
                process_name,
                remote_addr,
                anomaly_kind,
                risk_score,
                description,
                ..
            } => Alert {
                id,
                event_type: "network_anomaly".to_string(),
                severity: severity.clone(),
                source: format!("{}:{}", process_name, remote_addr),
                title: format!("Network anomaly: {} from {}", anomaly_kind, process_name),
                description: description.clone(),
                pid: Some(*pid),
                process_name: Some(process_name.clone()),
                file_path: None,
                remote_addr: Some(remote_addr.clone()),
                risk_score: *risk_score,
                action_taken: Self::determine_action(severity),
                acknowledged: false,
                created_at,
            },
            MonitorEvent::SecretLeak {
                severity,
                source,
                pattern_id,
                category,
                confidence,
                file_path,
                description,
                ..
            } => Alert {
                id,
                event_type: "secret_leak".to_string(),
                severity: severity.clone(),
                source: source.clone(),
                title: format!("Secret leak: {} ({})", pattern_id, category),
                description: description.clone(),
                pid: None,
                process_name: None,
                file_path: file_path.clone(),
                remote_addr: None,
                risk_score: *confidence,
                action_taken: Self::determine_action(severity),
                acknowledged: false,
                created_at,
            },
            MonitorEvent::OutputThreat {
                severity,
                pid,
                process_name,
                threat_type,
                description,
                ..
            } => Alert {
                id,
                event_type: "output_threat".to_string(),
                severity: severity.clone(),
                source: format!("pid:{}", pid),
                title: format!("Output threat: {} from {}", threat_type, process_name),
                description: description.clone(),
                pid: Some(*pid),
                process_name: Some(process_name.clone()),
                file_path: None,
                remote_addr: None,
                risk_score: 0.0,
                action_taken: Self::determine_action(severity),
                acknowledged: false,
                created_at,
            },
            MonitorEvent::ScanFinding {
                severity,
                file_path,
                line_number,
                title,
                description,
                ..
            } => Alert {
                id,
                event_type: "scan_finding".to_string(),
                severity: severity.clone(),
                source: format!("{}:{}", file_path, line_number),
                title: title.clone(),
                description: description.clone(),
                pid: None,
                process_name: None,
                file_path: Some(file_path.clone()),
                remote_addr: None,
                risk_score: 0.0,
                action_taken: Self::determine_action(severity),
                acknowledged: false,
                created_at,
            },
        }
    }

    /// Clean up expired entries from the dedup cache.
    pub fn cleanup_dedup(&mut self) {
        let now = Instant::now();
        self.dedup_cache
            .retain(|_, last_seen| now.duration_since(*last_seen).as_secs() < self.dedup_window_secs);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_file_change() -> MonitorEvent {
        MonitorEvent::FileChange {
            timestamp: "2026-01-01T00:00:00Z".to_string(),
            severity: EventSeverity::Warning,
            file_path: "/tmp/test.rs".to_string(),
            change_kind: "modified".to_string(),
            description: "File was modified".to_string(),
        }
    }

    fn make_process_risk() -> MonitorEvent {
        MonitorEvent::ProcessRisk {
            timestamp: "2026-01-01T00:00:00Z".to_string(),
            severity: EventSeverity::Threat,
            pid: 1234,
            process_name: "suspicious".to_string(),
            cmdline: "suspicious --flag".to_string(),
            risk_score: 0.9,
            description: "Suspicious process".to_string(),
        }
    }

    #[test]
    fn test_determine_action_info() {
        assert_eq!(
            AlertPipeline::determine_action(&EventSeverity::Info),
            AlertAction::LogOnly
        );
    }

    #[test]
    fn test_determine_action_warning() {
        assert_eq!(
            AlertPipeline::determine_action(&EventSeverity::Warning),
            AlertAction::Notify
        );
    }

    #[test]
    fn test_determine_action_threat() {
        assert_eq!(
            AlertPipeline::determine_action(&EventSeverity::Threat),
            AlertAction::Suspend
        );
    }

    #[test]
    fn test_determine_action_critical() {
        assert_eq!(
            AlertPipeline::determine_action(&EventSeverity::Critical),
            AlertAction::Kill
        );
    }

    #[test]
    fn test_process_event_creates_alert() {
        let mut pipeline = AlertPipeline::new();
        let event = make_file_change();
        let alert = pipeline.process_event(&event);
        assert!(alert.is_some(), "first event should create an alert");
        let alert = alert.unwrap();
        assert_eq!(alert.event_type, "file_change");
        assert_eq!(alert.severity, EventSeverity::Warning);
        assert_eq!(alert.action_taken, AlertAction::Notify);
        assert!(!alert.acknowledged);
    }

    #[test]
    fn test_dedup_suppresses_same_event() {
        let mut pipeline = AlertPipeline::new();
        let event = make_file_change();
        let first = pipeline.process_event(&event);
        assert!(first.is_some(), "first event should produce alert");
        let second = pipeline.process_event(&event);
        assert!(second.is_none(), "duplicate event should be suppressed");
    }

    #[test]
    fn test_dedup_allows_different_events() {
        let mut pipeline = AlertPipeline::new();
        let event1 = make_file_change();
        let event2 = make_process_risk();
        let first = pipeline.process_event(&event1);
        let second = pipeline.process_event(&event2);
        assert!(first.is_some(), "first event should produce alert");
        assert!(second.is_some(), "different event should also produce alert");
    }
}
