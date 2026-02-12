use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Instant;
use tokio::sync::broadcast;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum EventSeverity {
    Info,
    Warning,
    Threat,
    Critical,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum MonitorEvent {
    FileChange {
        timestamp: String,
        severity: EventSeverity,
        file_path: String,
        change_kind: String,
        description: String,
    },
    ProcessRisk {
        timestamp: String,
        severity: EventSeverity,
        pid: u32,
        process_name: String,
        cmdline: String,
        risk_score: f64,
        description: String,
    },
    NetworkAnomaly {
        timestamp: String,
        severity: EventSeverity,
        pid: u32,
        process_name: String,
        remote_addr: String,
        anomaly_kind: String,
        risk_score: f64,
        description: String,
    },
    SecretLeak {
        timestamp: String,
        severity: EventSeverity,
        source: String,
        pattern_id: String,
        category: String,
        confidence: f64,
        redacted_match: String,
        file_path: Option<String>,
        line_number: Option<u32>,
        description: String,
    },
    OutputThreat {
        timestamp: String,
        severity: EventSeverity,
        pid: u32,
        process_name: String,
        threat_type: String,
        matched_text: String,
        description: String,
    },
    ScanFinding {
        timestamp: String,
        severity: EventSeverity,
        rule_id: String,
        file_path: String,
        line_number: u32,
        title: String,
        description: String,
    },
}

impl MonitorEvent {
    /// Derive a deduplication key from the event kind and primary identifier.
    fn dedup_key(&self) -> String {
        match self {
            MonitorEvent::FileChange { file_path, change_kind, .. } => {
                format!("file_change:{}:{}", file_path, change_kind)
            }
            MonitorEvent::ProcessRisk { pid, process_name, .. } => {
                format!("process_risk:{}:{}", pid, process_name)
            }
            MonitorEvent::NetworkAnomaly { pid, remote_addr, anomaly_kind, .. } => {
                format!("network_anomaly:{}:{}:{}", pid, remote_addr, anomaly_kind)
            }
            MonitorEvent::SecretLeak { pattern_id, source, .. } => {
                format!("secret_leak:{}:{}", pattern_id, source)
            }
            MonitorEvent::OutputThreat { pid, threat_type, .. } => {
                format!("output_threat:{}:{}", pid, threat_type)
            }
            MonitorEvent::ScanFinding { rule_id, file_path, line_number, .. } => {
                format!("scan_finding:{}:{}:{}", rule_id, file_path, line_number)
            }
        }
    }
}

/// Central event bus for broadcasting monitor events to all subscribers.
pub struct EventBus {
    sender: broadcast::Sender<MonitorEvent>,
    dedup: Mutex<HashMap<String, Instant>>,
    dedup_window_secs: u64,
}

impl EventBus {
    /// Create a new EventBus with the given channel capacity.
    pub fn new(capacity: usize) -> Self {
        let (sender, _receiver) = broadcast::channel(capacity);
        Self {
            sender,
            dedup: Mutex::new(HashMap::new()),
            dedup_window_secs: 5,
        }
    }

    /// Check if an event should be published based on deduplication window.
    fn should_publish(&self, event: &MonitorEvent) -> bool {
        let key = event.dedup_key();
        let now = Instant::now();
        let mut map = self.dedup.lock().expect("dedup lock poisoned");

        if let Some(last_seen) = map.get(&key) {
            if now.duration_since(*last_seen).as_secs() < self.dedup_window_secs {
                return false;
            }
        }
        map.insert(key, now);
        true
    }

    /// Publish an event to all subscribers, skipping duplicates within the dedup window.
    pub fn publish(&self, event: MonitorEvent) -> Result<(), String> {
        if !self.should_publish(&event) {
            return Ok(());
        }
        // Ignore SendError (no active receivers) — that's fine.
        let _ = self.sender.send(event);
        Ok(())
    }

    /// Subscribe to the event bus and receive future events.
    pub fn subscribe(&self) -> broadcast::Receiver<MonitorEvent> {
        self.sender.subscribe()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_file_change(path: &str) -> MonitorEvent {
        MonitorEvent::FileChange {
            timestamp: "2026-01-01T00:00:00Z".to_string(),
            severity: EventSeverity::Warning,
            file_path: path.to_string(),
            change_kind: "modified".to_string(),
            description: "File was modified".to_string(),
        }
    }

    fn make_process_risk(pid: u32) -> MonitorEvent {
        MonitorEvent::ProcessRisk {
            timestamp: "2026-01-01T00:00:00Z".to_string(),
            severity: EventSeverity::Threat,
            pid,
            process_name: "suspicious".to_string(),
            cmdline: "suspicious --flag".to_string(),
            risk_score: 0.9,
            description: "Suspicious process".to_string(),
        }
    }

    #[tokio::test]
    async fn test_publish_subscribe() {
        let bus = EventBus::new(16);
        let mut rx = bus.subscribe();

        let event = make_file_change("/tmp/test.rs");
        bus.publish(event).unwrap();

        let received = rx.recv().await.unwrap();
        match received {
            MonitorEvent::FileChange { file_path, .. } => {
                assert_eq!(file_path, "/tmp/test.rs");
            }
            _ => panic!("expected FileChange event"),
        }
    }

    #[tokio::test]
    async fn test_multiple_subscribers() {
        let bus = EventBus::new(16);
        let mut rx1 = bus.subscribe();
        let mut rx2 = bus.subscribe();

        let event = make_file_change("/tmp/multi.rs");
        bus.publish(event).unwrap();

        let r1 = rx1.recv().await.unwrap();
        let r2 = rx2.recv().await.unwrap();

        match (&r1, &r2) {
            (
                MonitorEvent::FileChange { file_path: p1, .. },
                MonitorEvent::FileChange { file_path: p2, .. },
            ) => {
                assert_eq!(p1, "/tmp/multi.rs");
                assert_eq!(p2, "/tmp/multi.rs");
            }
            _ => panic!("expected FileChange events on both subscribers"),
        }
    }

    #[tokio::test]
    async fn test_dedup_suppresses_duplicate() {
        let bus = EventBus::new(16);
        let mut rx = bus.subscribe();

        let event1 = make_file_change("/tmp/dedup.rs");
        let event2 = make_file_change("/tmp/dedup.rs");

        bus.publish(event1).unwrap();
        bus.publish(event2).unwrap(); // should be suppressed

        // First event arrives
        let _ = rx.recv().await.unwrap();

        // Second should not arrive — use try_recv to confirm empty
        assert!(rx.try_recv().is_err());
    }

    #[tokio::test]
    async fn test_dedup_allows_different_events() {
        let bus = EventBus::new(16);
        let mut rx = bus.subscribe();

        let event1 = make_file_change("/tmp/a.rs");
        let event2 = make_process_risk(1234);

        bus.publish(event1).unwrap();
        bus.publish(event2).unwrap();

        let r1 = rx.recv().await.unwrap();
        let r2 = rx.recv().await.unwrap();

        assert!(matches!(r1, MonitorEvent::FileChange { .. }));
        assert!(matches!(r2, MonitorEvent::ProcessRisk { .. }));
    }
}
