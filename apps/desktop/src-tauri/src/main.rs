#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod alert_pipeline;
mod commands;
mod db;
mod dlp_patterns;
mod drift_detector;
mod event_bus;
mod monitor_loop;
mod network_inspector;
mod output_monitor;
mod proc_linux;
mod process_monitor;
mod prompt_injection;
mod protection;
mod quarantine;
mod rules;
mod scanner;
mod secret_detector;
mod skill_scanner;
mod sync;
mod tray;
mod watcher;

use db::Database;
use std::sync::Arc;
use tauri::Manager;
use tokio::sync::Mutex;
use tracing_subscriber::EnvFilter;

/// Shared application state accessible from Tauri commands and background tasks.
pub struct AppState {
    pub db: Arc<Database>,
    pub watcher: Mutex<Option<watcher::FileWatcher>>,
    pub sync_engine: Mutex<sync::SyncEngine>,
    pub rule_manager: Mutex<rules::RuleManager>,
    pub event_bus: Arc<event_bus::EventBus>,
    pub protection: Arc<Mutex<protection::ProtectionEngine>>,
    pub quarantine: Mutex<quarantine::Quarantine>,
    pub alert_pipeline: Mutex<alert_pipeline::AlertPipeline>,
    pub process_monitor: Mutex<process_monitor::ProcessMonitor>,
    pub network_inspector: Mutex<network_inspector::NetworkInspector>,
    pub monitor_loop: Mutex<Option<monitor_loop::MonitorLoop>>,
}

fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env())
        .init();

    let db = Database::new(None).expect("failed to initialize database");
    db.migrate().expect("failed to run database migrations");
    db.seed_builtin_rules().expect("failed to seed built-in rules");

    let sync_engine = sync::SyncEngine::new(None);
    let rule_manager = rules::RuleManager::new(None);
    let event_bus = Arc::new(event_bus::EventBus::new(256));
    let protection_engine = protection::ProtectionEngine::new(event_bus.clone());
    let quarantine_engine = quarantine::Quarantine::new();
    let alert_pipeline = alert_pipeline::AlertPipeline::new();
    let process_monitor = process_monitor::ProcessMonitor::new(Default::default());
    let network_inspector = network_inspector::NetworkInspector::new(Default::default());

    let state = AppState {
        db: Arc::new(db),
        watcher: Mutex::new(None),
        sync_engine: Mutex::new(sync_engine),
        rule_manager: Mutex::new(rule_manager),
        event_bus,
        protection: Arc::new(Mutex::new(protection_engine)),
        quarantine: Mutex::new(quarantine_engine),
        alert_pipeline: Mutex::new(alert_pipeline),
        process_monitor: Mutex::new(process_monitor),
        network_inspector: Mutex::new(network_inspector),
        monitor_loop: Mutex::new(None),
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(state)
        .setup(|app| {
            tray::setup_tray(app)?;

            // Auto-start monitoring on launch so network scanning and
            // event consumption are active immediately.
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let state = handle.state::<AppState>();

                // Set protection mode to active
                let _ = state.db.set_protection_state("mode", "active");
                {
                    let mut prot: tokio::sync::MutexGuard<'_, protection::ProtectionEngine> =
                        state.protection.lock().await;
                    prot.set_mode(protection::ProtectionMode::Active);
                    prot.add_monitor("network_inspector".to_string());
                }

                // Start the monitor loop (no tracked PIDs or watch paths —
                // network scanner and event consumer still operate).
                let monitor = monitor_loop::MonitorLoop::start(
                    vec![],
                    state.event_bus.clone(),
                    state.db.clone(),
                    state.protection.clone(),
                    handle.clone(),
                );

                let mut loop_lock = state.monitor_loop.lock().await;
                *loop_lock = Some(monitor);
                tracing::info!("auto-started monitoring on launch");
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_findings,
            commands::get_activity_log,
            commands::start_watching,
            commands::stop_watching,
            commands::run_scan,
            commands::get_scan_status,
            commands::dismiss_finding,
            commands::sync_findings,
            commands::update_rules,
            commands::get_rule_versions,
            commands::get_stats,
            commands::get_protection_status,
            commands::set_protection_mode,
            commands::get_local_alerts,
            commands::acknowledge_local_alert,
            commands::get_quarantine_log_cmd,
            commands::get_live_events,
            commands::run_full_scan,
            commands::start_monitoring,
            commands::stop_monitoring,
            commands::release_quarantined,
            commands::kill_quarantined,
            commands::get_tracked_processes,
            commands::get_network_connections,
            commands::get_scan_progress,
        ])
        .run(tauri::generate_context!())
        .expect("error running ClawSecurity");
}
