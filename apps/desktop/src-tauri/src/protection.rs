use serde::{Deserialize, Serialize};
use std::sync::Arc;

use crate::event_bus::EventBus;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ProtectionMode {
    Active,
    Paused,
    ScanOnly,
    Disabled,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProtectionStatus {
    pub mode: ProtectionMode,
    pub monitors_running: Vec<String>,
    pub started_at: Option<String>,
    pub events_today: u64,
    pub threats_blocked_today: u64,
}

/// Manages the protection state and coordinates with the event bus.
pub struct ProtectionEngine {
    mode: ProtectionMode,
    #[allow(dead_code)]
    event_bus: Arc<EventBus>,
    monitors_running: Vec<String>,
    started_at: Option<String>,
    events_today: u64,
    threats_blocked_today: u64,
}

impl ProtectionEngine {
    pub fn new(event_bus: Arc<EventBus>) -> Self {
        Self {
            mode: ProtectionMode::Disabled,
            event_bus,
            monitors_running: Vec::new(),
            started_at: None,
            events_today: 0,
            threats_blocked_today: 0,
        }
    }

    /// Update the protection mode.
    pub fn set_mode(&mut self, mode: ProtectionMode) {
        if mode == ProtectionMode::Active && self.started_at.is_none() {
            self.started_at = Some(chrono::Utc::now().to_rfc3339());
        }
        self.mode = mode;
    }

    /// Get the current protection status.
    pub fn status(&self) -> ProtectionStatus {
        ProtectionStatus {
            mode: self.mode.clone(),
            monitors_running: self.monitors_running.clone(),
            started_at: self.started_at.clone(),
            events_today: self.events_today,
            threats_blocked_today: self.threats_blocked_today,
        }
    }

    /// Register a monitor as running.
    pub fn add_monitor(&mut self, name: String) {
        if !self.monitors_running.contains(&name) {
            self.monitors_running.push(name);
        }
    }

    /// Increment the total events counter.
    pub fn increment_events(&mut self) {
        self.events_today += 1;
    }

    /// Increment the threats blocked counter.
    pub fn increment_threats(&mut self) {
        self.threats_blocked_today += 1;
    }

    /// Returns true if live monitoring is enabled (Active mode).
    pub fn is_monitoring_enabled(&self) -> bool {
        self.mode == ProtectionMode::Active
    }

    /// Returns true if scanning is enabled (Active or ScanOnly mode).
    pub fn is_scanning_enabled(&self) -> bool {
        matches!(self.mode, ProtectionMode::Active | ProtectionMode::ScanOnly)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_engine() -> ProtectionEngine {
        let bus = Arc::new(EventBus::new(16));
        ProtectionEngine::new(bus)
    }

    #[test]
    fn test_default_mode() {
        let engine = make_engine();
        assert_eq!(engine.mode, ProtectionMode::Disabled);
    }

    #[test]
    fn test_set_mode() {
        let mut engine = make_engine();
        engine.set_mode(ProtectionMode::Active);
        assert_eq!(engine.mode, ProtectionMode::Active);
        engine.set_mode(ProtectionMode::Paused);
        assert_eq!(engine.mode, ProtectionMode::Paused);
        engine.set_mode(ProtectionMode::ScanOnly);
        assert_eq!(engine.mode, ProtectionMode::ScanOnly);
    }

    #[test]
    fn test_status() {
        let mut engine = make_engine();
        engine.set_mode(ProtectionMode::Active);
        engine.add_monitor("file_watcher".to_string());
        engine.increment_events();
        engine.increment_events();
        engine.increment_threats();

        let status = engine.status();
        assert_eq!(status.mode, ProtectionMode::Active);
        assert_eq!(status.monitors_running, vec!["file_watcher".to_string()]);
        assert!(status.started_at.is_some());
        assert_eq!(status.events_today, 2);
        assert_eq!(status.threats_blocked_today, 1);
    }

    #[test]
    fn test_monitoring_enabled() {
        let mut engine = make_engine();

        engine.set_mode(ProtectionMode::Active);
        assert!(engine.is_monitoring_enabled());

        engine.set_mode(ProtectionMode::Paused);
        assert!(!engine.is_monitoring_enabled());

        engine.set_mode(ProtectionMode::ScanOnly);
        assert!(!engine.is_monitoring_enabled());

        engine.set_mode(ProtectionMode::Disabled);
        assert!(!engine.is_monitoring_enabled());
    }

    #[test]
    fn test_scanning_enabled() {
        let mut engine = make_engine();

        engine.set_mode(ProtectionMode::Active);
        assert!(engine.is_scanning_enabled());

        engine.set_mode(ProtectionMode::ScanOnly);
        assert!(engine.is_scanning_enabled());

        engine.set_mode(ProtectionMode::Paused);
        assert!(!engine.is_scanning_enabled());

        engine.set_mode(ProtectionMode::Disabled);
        assert!(!engine.is_scanning_enabled());
    }
}
