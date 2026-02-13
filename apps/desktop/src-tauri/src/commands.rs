use crate::db::{FindingStats, LocalFinding, LocalAlert, LocalQuarantineEntry, StoredEvent, ActivityLogEntry, RuleVersion};
use crate::monitor_loop::MonitorLoop;
use crate::network_inspector::OutboundConnection;
use crate::process_monitor::TrackedProcess;
use crate::protection::{ProtectionMode, ProtectionStatus};
use crate::watcher::{FileChangeKind, FileWatcher, WatchConfig};
use crate::AppState;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::State;

/// Response wrapper for IPC commands.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandResult<T: Serialize> {
    pub success: bool,
    pub data: Option<T>,
    pub error: Option<String>,
}

impl<T: Serialize> CommandResult<T> {
    fn ok(data: T) -> Self {
        CommandResult {
            success: true,
            data: Some(data),
            error: None,
        }
    }

    fn err(msg: impl Into<String>) -> Self {
        CommandResult {
            success: false,
            data: None,
            error: Some(msg.into()),
        }
    }
}

/// IPC: Get all findings from the local database.
#[tauri::command]
pub fn get_findings(
    state: State<'_, AppState>,
    include_dismissed: Option<bool>,
) -> CommandResult<Vec<LocalFinding>> {
    match state.db.get_findings(include_dismissed.unwrap_or(false)) {
        Ok(findings) => CommandResult::ok(findings),
        Err(e) => CommandResult::err(e.to_string()),
    }
}

/// IPC: Get recent activity log entries.
#[tauri::command]
pub fn get_activity_log(
    state: State<'_, AppState>,
    limit: Option<i64>,
) -> CommandResult<Vec<ActivityLogEntry>> {
    match state.db.get_activity_log(limit.unwrap_or(100)) {
        Ok(entries) => CommandResult::ok(entries),
        Err(e) => CommandResult::err(e.to_string()),
    }
}

/// IPC: Start watching directories for file changes.
#[tauri::command]
pub async fn start_watching(
    state: State<'_, AppState>,
    watch_paths: Vec<String>,
) -> Result<CommandResult<String>, ()> {
    let config = WatchConfig {
        watch_paths: watch_paths.into_iter().map(PathBuf::from).collect(),
        ..Default::default()
    };

    let bus = state.event_bus.clone();
    let watcher_result = FileWatcher::start(config, move |event| {
        let kind_str = match event.kind {
            FileChangeKind::Created => "create",
            FileChangeKind::Modified => "modified",
            FileChangeKind::Deleted => "remove",
            FileChangeKind::Renamed => "renamed",
        };
        MonitorLoop::on_file_change(&bus, &event.path.to_string_lossy(), kind_str);
    });

    let mut watcher_lock = state.watcher.lock().await;
    match watcher_result {
        Ok(watcher) => {
            *watcher_lock = Some(watcher);
            Ok(CommandResult::ok("watching started".to_string()))
        }
        Err(e) => Ok(CommandResult::err(e.to_string())),
    }
}

/// IPC: Stop watching directories.
#[tauri::command]
pub async fn stop_watching(
    state: State<'_, AppState>,
) -> Result<CommandResult<String>, ()> {
    let mut watcher_lock = state.watcher.lock().await;
    *watcher_lock = None;
    Ok(CommandResult::ok("watching stopped".to_string()))
}

/// Request payload for running a scan.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanRequest {
    pub target_path: String,
    pub engines: Option<Vec<String>>,
}

/// IPC: Run a security scan on a target path.
#[tauri::command]
pub async fn run_scan(
    _state: State<'_, AppState>,
    _request: ScanRequest,
) -> Result<CommandResult<String>, ()> {
    // TODO: Implement scan execution
    Ok(CommandResult::ok("scan-id-placeholder".to_string()))
}

/// IPC: Get scan status (for async scan tracking).
#[tauri::command]
pub fn get_scan_status(
    _state: State<'_, AppState>,
    _scan_id: String,
) -> CommandResult<String> {
    // TODO: Track scan progress via scan ID
    CommandResult::ok("completed".to_string())
}

/// IPC: Dismiss a finding.
#[tauri::command]
pub fn dismiss_finding(
    state: State<'_, AppState>,
    finding_id: String,
) -> CommandResult<String> {
    match state.db.dismiss_finding(&finding_id) {
        Ok(()) => CommandResult::ok("dismissed".to_string()),
        Err(e) => CommandResult::err(e.to_string()),
    }
}

/// IPC: Trigger cloud sync of unsynced findings.
#[tauri::command]
pub async fn sync_findings(
    state: State<'_, AppState>,
) -> Result<CommandResult<u64>, ()> {
    let unsynced = match state.db.get_unsynced_findings() {
        Ok(f) => f,
        Err(e) => return Ok(CommandResult::err(e.to_string())),
    };

    if unsynced.is_empty() {
        return Ok(CommandResult::ok(0));
    }

    let sync_engine = state.sync_engine.lock().await;
    match sync_engine.upload_findings(&unsynced).await {
        Ok(response) => {
            let synced_count = response.synced_ids.len() as u64;
            if let Err(e) = state.db.mark_synced(&response.synced_ids) {
                return Ok(CommandResult::err(e.to_string()));
            }
            Ok(CommandResult::ok(synced_count))
        }
        Err(e) => Ok(CommandResult::err(e.to_string())),
    }
}

/// IPC: Check for and apply rule updates.
#[tauri::command]
pub async fn update_rules(
    state: State<'_, AppState>,
) -> Result<CommandResult<u64>, ()> {
    let current_rules = match state.db.get_rule_versions() {
        Ok(r) => r,
        Err(e) => return Ok(CommandResult::err(e.to_string())),
    };

    let rule_manager = state.rule_manager.lock().await;
    match rule_manager.check_for_updates(&current_rules).await {
        Ok(updated) => {
            let count = updated.len() as u64;
            for rule in &updated {
                if let Err(e) = state.db.upsert_rule(rule) {
                    return Ok(CommandResult::err(e.to_string()));
                }
            }
            Ok(CommandResult::ok(count))
        }
        Err(e) => Ok(CommandResult::err(e.to_string())),
    }
}

/// IPC: Get installed rule versions.
#[tauri::command]
pub fn get_rule_versions(
    state: State<'_, AppState>,
) -> CommandResult<Vec<RuleVersion>> {
    match state.db.get_rule_versions() {
        Ok(rules) => CommandResult::ok(rules),
        Err(e) => CommandResult::err(e.to_string()),
    }
}

/// IPC: Get aggregate finding statistics.
#[tauri::command]
pub fn get_stats(
    state: State<'_, AppState>,
) -> CommandResult<FindingStats> {
    match state.db.get_stats() {
        Ok(stats) => CommandResult::ok(stats),
        Err(e) => CommandResult::err(e.to_string()),
    }
}

/// IPC: Get protection status.
#[tauri::command]
pub async fn get_protection_status(
    state: State<'_, AppState>,
) -> Result<CommandResult<ProtectionStatus>, ()> {
    let prot = state.protection.lock().await;
    Ok(CommandResult::ok(prot.status()))
}

/// IPC: Set protection mode (updates both DB and in-memory ProtectionEngine).
#[tauri::command]
pub async fn set_protection_mode(
    state: State<'_, AppState>,
    mode: String,
) -> Result<CommandResult<String>, ()> {
    if let Err(e) = state.db.set_protection_state("mode", &mode) {
        return Ok(CommandResult::err(e.to_string()));
    }
    let mut prot = state.protection.lock().await;
    match mode.as_str() {
        "active" => prot.set_mode(ProtectionMode::Active),
        "paused" => prot.set_mode(ProtectionMode::Paused),
        "scanonly" => prot.set_mode(ProtectionMode::ScanOnly),
        _ => prot.set_mode(ProtectionMode::Disabled),
    }
    Ok(CommandResult::ok(mode))
}

/// IPC: Get local alerts.
#[tauri::command]
pub fn get_local_alerts(
    state: State<'_, AppState>,
    limit: Option<i64>,
    severity: Option<String>,
) -> CommandResult<Vec<LocalAlert>> {
    match state
        .db
        .get_alerts(limit.unwrap_or(50), severity.as_deref(), None)
    {
        Ok(alerts) => CommandResult::ok(alerts),
        Err(e) => CommandResult::err(e.to_string()),
    }
}

/// IPC: Acknowledge a local alert.
#[tauri::command]
pub fn acknowledge_local_alert(
    state: State<'_, AppState>,
    alert_id: String,
) -> CommandResult<String> {
    match state.db.acknowledge_alert(&alert_id) {
        Ok(()) => CommandResult::ok("acknowledged".to_string()),
        Err(e) => CommandResult::err(e.to_string()),
    }
}

/// IPC: Get quarantine log.
#[tauri::command]
pub fn get_quarantine_log_cmd(
    state: State<'_, AppState>,
    limit: Option<i64>,
) -> CommandResult<Vec<LocalQuarantineEntry>> {
    match state.db.get_quarantine_log(limit.unwrap_or(50)) {
        Ok(entries) => CommandResult::ok(entries),
        Err(e) => CommandResult::err(e.to_string()),
    }
}

/// IPC: Get live monitor events.
#[tauri::command]
pub fn get_live_events(
    state: State<'_, AppState>,
    limit: Option<i64>,
) -> CommandResult<Vec<StoredEvent>> {
    match state.db.get_monitor_events(limit.unwrap_or(100)) {
        Ok(events) => CommandResult::ok(events),
        Err(e) => CommandResult::err(e.to_string()),
    }
}

/// IPC: Run a full semgrep scan.
#[tauri::command]
pub async fn run_full_scan(
    _state: State<'_, AppState>,
    target_path: String,
) -> Result<CommandResult<String>, ()> {
    match tokio::process::Command::new("semgrep")
        .args([
            "--json",
            "--config",
            "p/security-audit",
            "--timeout",
            "120",
            &target_path,
        ])
        .output()
        .await
    {
        Ok(output) => {
            if output.status.success() {
                let stdout = String::from_utf8_lossy(&output.stdout).to_string();
                Ok(CommandResult::ok(stdout))
            } else {
                let stderr = String::from_utf8_lossy(&output.stderr).to_string();
                Ok(CommandResult::err(format!("scan failed: {}", stderr)))
            }
        }
        Err(e) => Ok(CommandResult::err(format!("semgrep not found: {}", e))),
    }
}

/// IPC: Start monitoring with specified watch paths and tracked PIDs.
#[tauri::command]
pub async fn start_monitoring(
    state: State<'_, AppState>,
    app: tauri::AppHandle,
    watch_paths: Vec<String>,
    tracked_pids: Vec<u32>,
) -> Result<CommandResult<String>, ()> {
    // Stop existing monitor loop if running
    {
        let mut loop_lock = state.monitor_loop.lock().await;
        if let Some(existing) = loop_lock.take() {
            existing.stop().await;
        }
    }

    // Update protection mode to active
    if let Err(e) = state.db.set_protection_state("mode", "active") {
        return Ok(CommandResult::err(e.to_string()));
    }

    // Configure process monitor with tracked PIDs
    {
        let mut pm = state.process_monitor.lock().await;
        *pm = crate::process_monitor::ProcessMonitor::new(
            crate::process_monitor::ProcessMonitorConfig {
                tracked_parent_pids: tracked_pids.clone(),
                ..Default::default()
            },
        );
    }

    // Configure network inspector with tracked PIDs
    {
        let mut ni = state.network_inspector.lock().await;
        *ni = crate::network_inspector::NetworkInspector::new(
            crate::network_inspector::NetworkInspectorConfig {
                tracked_pids: tracked_pids.clone(),
                ..Default::default()
            },
        );
    }

    // Set protection engine to monitor mode
    {
        let mut prot = state.protection.lock().await;
        prot.set_mode(ProtectionMode::Active);
        prot.add_monitor("process_monitor".to_string());
        prot.add_monitor("network_inspector".to_string());
    }

    // Start file watcher if paths provided, wiring events through the event bus
    if !watch_paths.is_empty() {
        let event_bus_for_watcher = state.event_bus.clone();
        let config = WatchConfig {
            watch_paths: watch_paths.into_iter().map(PathBuf::from).collect(),
            ..Default::default()
        };

        let watcher_result = FileWatcher::start(config, move |event| {
            let kind_str = match event.kind {
                FileChangeKind::Created => "create",
                FileChangeKind::Modified => "modified",
                FileChangeKind::Deleted => "remove",
                FileChangeKind::Renamed => "renamed",
            };
            MonitorLoop::on_file_change(
                &event_bus_for_watcher,
                &event.path.to_string_lossy(),
                kind_str,
            );
        });

        let mut watcher_lock = state.watcher.lock().await;
        match watcher_result {
            Ok(watcher) => {
                *watcher_lock = Some(watcher);
                let mut prot = state.protection.lock().await;
                prot.add_monitor("file_watcher".to_string());
            }
            Err(e) => {
                return Ok(CommandResult::err(format!("watcher failed: {}", e)));
            }
        }
    }

    // Spawn the background monitor loop
    let monitor = MonitorLoop::start(
        tracked_pids,
        state.event_bus.clone(),
        state.db.clone(),
        state.protection.clone(),
        app,
    );

    {
        let mut loop_lock = state.monitor_loop.lock().await;
        *loop_lock = Some(monitor);
    }

    Ok(CommandResult::ok("monitoring started".to_string()))
}

/// IPC: Stop all monitoring.
#[tauri::command]
pub async fn stop_monitoring(
    state: State<'_, AppState>,
) -> Result<CommandResult<String>, ()> {
    // Stop monitor loop
    {
        let mut loop_lock = state.monitor_loop.lock().await;
        if let Some(monitor) = loop_lock.take() {
            monitor.stop().await;
        }
    }

    // Stop file watcher
    {
        let mut watcher_lock = state.watcher.lock().await;
        *watcher_lock = None;
    }

    // Set protection mode to disabled
    {
        let mut prot = state.protection.lock().await;
        prot.set_mode(ProtectionMode::Disabled);
    }

    if let Err(e) = state.db.set_protection_state("mode", "disabled") {
        return Ok(CommandResult::err(e.to_string()));
    }

    Ok(CommandResult::ok("monitoring stopped".to_string()))
}

/// IPC: Release a quarantined process (SIGCONT).
#[tauri::command]
pub async fn release_quarantined(
    state: State<'_, AppState>,
    entry_id: i64,
) -> Result<CommandResult<String>, ()> {
    // Get the quarantine entry to find the PID
    let entries = match state.db.get_quarantine_log(1000) {
        Ok(e) => e,
        Err(e) => return Ok(CommandResult::err(e.to_string())),
    };

    let entry = match entries.iter().find(|e| e.id == entry_id) {
        Some(e) => e,
        None => return Ok(CommandResult::err("quarantine entry not found".to_string())),
    };

    // Resume the process
    let q = state.quarantine.lock().await;
    if let Err(e) = q.resume(entry.pid as u32) {
        return Ok(CommandResult::err(format!("resume failed: {}", e)));
    }

    // Mark as released in DB
    if let Err(e) = state.db.release_quarantine(entry_id) {
        return Ok(CommandResult::err(e.to_string()));
    }

    Ok(CommandResult::ok("released".to_string()))
}

/// IPC: Kill a quarantined process (SIGKILL).
#[tauri::command]
pub async fn kill_quarantined(
    state: State<'_, AppState>,
    entry_id: i64,
) -> Result<CommandResult<String>, ()> {
    let entries = match state.db.get_quarantine_log(1000) {
        Ok(e) => e,
        Err(e) => return Ok(CommandResult::err(e.to_string())),
    };

    let entry = match entries.iter().find(|e| e.id == entry_id) {
        Some(e) => e,
        None => return Ok(CommandResult::err("quarantine entry not found".to_string())),
    };

    let q = state.quarantine.lock().await;
    if let Err(e) = q.kill_process(entry.pid as u32) {
        return Ok(CommandResult::err(format!("kill failed: {}", e)));
    }

    // Mark as released (killed) in DB
    if let Err(e) = state.db.release_quarantine(entry_id) {
        return Ok(CommandResult::err(e.to_string()));
    }

    Ok(CommandResult::ok("killed".to_string()))
}

/// IPC: Get tracked agent child processes.
#[tauri::command]
pub async fn get_tracked_processes(
    state: State<'_, AppState>,
) -> Result<CommandResult<Vec<TrackedProcess>>, ()> {
    let pm = state.process_monitor.lock().await;
    match pm.list_children() {
        Ok(procs) => Ok(CommandResult::ok(procs)),
        Err(e) => Ok(CommandResult::err(e.to_string())),
    }
}

/// IPC: Get current outbound network connections.
#[tauri::command]
pub async fn get_network_connections(
    state: State<'_, AppState>,
) -> Result<CommandResult<Vec<OutboundConnection>>, ()> {
    let ni = state.network_inspector.lock().await;
    match ni.list_connections() {
        Ok(conns) => Ok(CommandResult::ok(conns)),
        Err(e) => Ok(CommandResult::err(e.to_string())),
    }
}

/// Scan progress information.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanProgress {
    pub scan_id: String,
    pub status: String,
    pub progress_pct: u8,
    pub findings_count: u32,
    pub errors_count: u32,
}

/// IPC: Get progress of a running scan.
#[tauri::command]
pub fn get_scan_progress(
    _state: State<'_, AppState>,
    scan_id: String,
) -> CommandResult<ScanProgress> {
    // Scan tracking is placeholder -- return completed status for now.
    CommandResult::ok(ScanProgress {
        scan_id,
        status: "completed".to_string(),
        progress_pct: 100,
        findings_count: 0,
        errors_count: 0,
    })
}
