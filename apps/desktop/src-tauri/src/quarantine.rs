use serde::{Deserialize, Serialize};
use thiserror::Error;
use tracing::info;

#[derive(Error, Debug)]
pub enum QuarantineError {
    #[error("process not found: {0}")]
    ProcessNotFound(u32),
    #[error("permission denied for pid {0}")]
    PermissionDenied(u32),
    #[error("signal failed: {0}")]
    SignalFailed(String),
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum QuarantineAction {
    Suspended,
    Killed,
    Released,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuarantineEntry {
    pub id: i64,
    pub pid: u32,
    pub process_name: String,
    pub cmdline: String,
    pub reason: String,
    pub action: QuarantineAction,
    pub timestamp: String,
    pub released: bool,
}

pub struct Quarantine;

impl Quarantine {
    pub fn new() -> Self {
        Quarantine
    }

    /// Suspend a process (SIGSTOP).
    pub fn suspend(&self, pid: u32) -> Result<(), QuarantineError> {
        self.send_signal(pid, libc::SIGSTOP)
    }

    /// Resume a suspended process (SIGCONT).
    pub fn resume(&self, pid: u32) -> Result<(), QuarantineError> {
        self.send_signal(pid, libc::SIGCONT)
    }

    /// Kill a process (SIGKILL).
    pub fn kill_process(&self, pid: u32) -> Result<(), QuarantineError> {
        self.send_signal(pid, libc::SIGKILL)
    }

    /// Check if a process is alive.
    pub fn is_alive(&self, pid: u32) -> bool {
        unsafe { libc::kill(pid as i32, 0) == 0 }
    }

    fn send_signal(&self, pid: u32, signal: i32) -> Result<(), QuarantineError> {
        let result = unsafe { libc::kill(pid as i32, signal) };
        if result == 0 {
            info!("sent signal {} to pid {}", signal, pid);
            Ok(())
        } else {
            let err = std::io::Error::last_os_error();
            if err.kind() == std::io::ErrorKind::PermissionDenied {
                Err(QuarantineError::PermissionDenied(pid))
            } else {
                Err(QuarantineError::SignalFailed(err.to_string()))
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_is_alive_self() {
        let q = Quarantine::new();
        let pid = std::process::id();
        assert!(q.is_alive(pid), "own process should be alive");
    }

    #[test]
    fn test_is_alive_nonexistent() {
        let q = Quarantine::new();
        assert!(!q.is_alive(99_999_999), "nonexistent pid should not be alive");
    }
}
