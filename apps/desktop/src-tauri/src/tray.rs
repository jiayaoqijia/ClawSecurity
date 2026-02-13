use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, Manager,
};
use thiserror::Error;
use tracing::info;

#[derive(Error, Debug)]
pub enum TrayError {
    #[error("tray setup failed: {0}")]
    Setup(String),
    #[error("tauri error: {0}")]
    Tauri(#[from] tauri::Error),
}

/// Menu item identifiers.
const MENU_SHOW_DASHBOARD: &str = "show_dashboard";
const MENU_PAUSE_MONITORING: &str = "pause_monitoring";
const MENU_RESUME_MONITORING: &str = "resume_monitoring";
const MENU_SYNC_NOW: &str = "sync_now";
const MENU_QUIT: &str = "quit";

/// Set up the system tray icon and context menu.
pub fn setup_tray(app: &App) -> Result<(), TrayError> {
    let show_dashboard = MenuItemBuilder::with_id(MENU_SHOW_DASHBOARD, "Show Dashboard")
        .build(app)
        .map_err(|e| TrayError::Setup(e.to_string()))?;

    let pause_monitoring = MenuItemBuilder::with_id(MENU_PAUSE_MONITORING, "Pause Monitoring")
        .build(app)
        .map_err(|e| TrayError::Setup(e.to_string()))?;

    let sync_now = MenuItemBuilder::with_id(MENU_SYNC_NOW, "Sync Now")
        .build(app)
        .map_err(|e| TrayError::Setup(e.to_string()))?;

    let quit = MenuItemBuilder::with_id(MENU_QUIT, "Quit ClawSec Guard")
        .build(app)
        .map_err(|e| TrayError::Setup(e.to_string()))?;

    let menu = MenuBuilder::new(app)
        .item(&show_dashboard)
        .separator()
        .item(&pause_monitoring)
        .item(&sync_now)
        .separator()
        .item(&quit)
        .build()
        .map_err(|e| TrayError::Setup(e.to_string()))?;

    let _tray = TrayIconBuilder::new()
        .menu(&menu)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
        })
        .on_menu_event(move |app, event| {
            let id = event.id().as_ref();
            match id {
                id if id == MENU_SHOW_DASHBOARD => {
                    info!("showing dashboard");
                    if let Some(window) = app.get_webview_window("main") {
                        let _ = window.show();
                        let _ = window.set_focus();
                    }
                }
                id if id == MENU_PAUSE_MONITORING => {
                    info!("pausing monitoring");
                    // TODO: Pause file watcher and process monitor
                    // Emit event to frontend: app.emit("monitoring-paused", ())
                }
                id if id == MENU_SYNC_NOW => {
                    info!("manual sync triggered");
                    // TODO: Trigger immediate sync
                    // Emit event to frontend: app.emit("sync-started", ())
                }
                id if id == MENU_QUIT => {
                    info!("quitting");
                    app.exit(0);
                }
                _ => {}
            }
        })
        .build(app)
        .map_err(|e| TrayError::Setup(e.to_string()))?;

    info!("system tray initialized");
    Ok(())
}
