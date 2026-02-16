// Library crate — re-exports modules so integration tests can access them.

pub mod alert_pipeline;
pub mod db;
pub mod dlp_patterns;
pub mod drift_detector;
pub mod event_bus;
pub mod monitor_loop;
pub mod network_inspector;
pub mod output_monitor;
pub mod proc_linux;
pub mod process_monitor;
pub mod prompt_injection;
pub mod protection;
pub mod quarantine;
pub mod rules;
pub mod scanner;
pub mod secret_detector;
pub mod skill_scanner;
pub mod sync;
pub mod tray;
pub mod watcher;
