#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;
mod db;
mod network_inspector;
mod process_monitor;
mod rules;
mod scanner;
mod skill_scanner;
mod sync;
mod tray;
mod watcher;

use db::Database;
use std::sync::Arc;
use tokio::sync::Mutex;
use tracing_subscriber::EnvFilter;

/// Shared application state accessible from Tauri commands and background tasks.
pub struct AppState {
    pub db: Database,
    pub watcher: Mutex<Option<watcher::FileWatcher>>,
    pub sync_engine: Mutex<sync::SyncEngine>,
    pub rule_manager: Mutex<rules::RuleManager>,
}

fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env())
        .init();

    let db = Database::new(None).expect("failed to initialize database");
    db.migrate().expect("failed to run database migrations");

    let sync_engine = sync::SyncEngine::new(None);
    let rule_manager = rules::RuleManager::new(None);

    let state = Arc::new(AppState {
        db,
        watcher: Mutex::new(None),
        sync_engine: Mutex::new(sync_engine),
        rule_manager: Mutex::new(rule_manager),
    });

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(state)
        .setup(|app| {
            tray::setup_tray(app)?;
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
        ])
        .run(tauri::generate_context!())
        .expect("error running ClawSec Guard");
}
