use crate::db::{FindingStats, LocalFinding, ActivityLogEntry, RuleVersion};
use crate::watcher::{FileWatcher, WatchConfig};
use crate::AppState;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Arc;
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
    state: State<'_, Arc<AppState>>,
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
    state: State<'_, Arc<AppState>>,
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
    state: State<'_, Arc<AppState>>,
    watch_paths: Vec<String>,
) -> Result<CommandResult<String>, ()> {
    let config = WatchConfig {
        watch_paths: watch_paths.into_iter().map(PathBuf::from).collect(),
        ..Default::default()
    };

    let watcher_result = FileWatcher::start(config, |event| {
        // TODO: On file change, trigger scan and store findings
        // This callback runs in the notify thread. Use a channel
        // to send events to the async runtime for processing.
        tracing::info!("file changed: {:?}", event);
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
    state: State<'_, Arc<AppState>>,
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
    state: State<'_, Arc<AppState>>,
    request: ScanRequest,
) -> Result<CommandResult<String>, ()> {
    // TODO: Implement scan execution
    //
    // 1. Create Scanner with config
    // 2. Run scan_directory or scan_file
    // 3. Convert Semgrep findings to InsertFinding
    // 4. Store in database via state.db.insert_finding
    // 5. Return scan ID
    Ok(CommandResult::ok("scan-id-placeholder".to_string()))
}

/// IPC: Get scan status (for async scan tracking).
#[tauri::command]
pub fn get_scan_status(
    state: State<'_, Arc<AppState>>,
    scan_id: String,
) -> CommandResult<String> {
    // TODO: Track scan progress via scan ID
    CommandResult::ok("completed".to_string())
}

/// IPC: Dismiss a finding.
#[tauri::command]
pub fn dismiss_finding(
    state: State<'_, Arc<AppState>>,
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
    state: State<'_, Arc<AppState>>,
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
    state: State<'_, Arc<AppState>>,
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
    state: State<'_, Arc<AppState>>,
) -> CommandResult<Vec<RuleVersion>> {
    match state.db.get_rule_versions() {
        Ok(rules) => CommandResult::ok(rules),
        Err(e) => CommandResult::err(e.to_string()),
    }
}

/// IPC: Get aggregate finding statistics.
#[tauri::command]
pub fn get_stats(
    state: State<'_, Arc<AppState>>,
) -> CommandResult<FindingStats> {
    match state.db.get_stats() {
        Ok(stats) => CommandResult::ok(stats),
        Err(e) => CommandResult::err(e.to_string()),
    }
}
