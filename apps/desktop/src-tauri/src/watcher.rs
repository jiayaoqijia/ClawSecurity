use notify::{
    event::ModifyKind, Config, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher,
};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::mpsc;
use thiserror::Error;
use tracing::{debug, info, warn};

#[derive(Error, Debug)]
pub enum WatcherError {
    #[error("notify error: {0}")]
    Notify(#[from] notify::Error),
    #[error("watcher not running")]
    NotRunning,
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
}

/// A file change event emitted by the watcher.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileChangeEvent {
    pub path: PathBuf,
    pub kind: FileChangeKind,
}

/// Kind of file system change detected.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum FileChangeKind {
    Created,
    Modified,
    Deleted,
    Renamed,
}

/// Configuration for the file watcher.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WatchConfig {
    /// Directories to watch recursively.
    pub watch_paths: Vec<PathBuf>,
    /// Glob patterns of files/dirs to ignore (from `.clawsecignore`).
    pub ignore_patterns: Vec<String>,
    /// File extensions to scan (empty = scan all).
    pub scan_extensions: Vec<String>,
}

impl Default for WatchConfig {
    fn default() -> Self {
        WatchConfig {
            watch_paths: vec![],
            ignore_patterns: default_ignore_patterns(),
            scan_extensions: default_scan_extensions(),
        }
    }
}

/// Returns default ignore patterns similar to .gitignore conventions.
fn default_ignore_patterns() -> Vec<String> {
    vec![
        "node_modules/**".to_string(),
        ".git/**".to_string(),
        "target/**".to_string(),
        "dist/**".to_string(),
        ".next/**".to_string(),
        "__pycache__/**".to_string(),
        "*.lock".to_string(),
        "*.log".to_string(),
    ]
}

/// Returns default file extensions to scan for security issues.
fn default_scan_extensions() -> Vec<String> {
    vec![
        "ts".to_string(),
        "tsx".to_string(),
        "js".to_string(),
        "jsx".to_string(),
        "py".to_string(),
        "rs".to_string(),
        "go".to_string(),
        "sol".to_string(),
        "yaml".to_string(),
        "yml".to_string(),
        "json".to_string(),
        "toml".to_string(),
        "env".to_string(),
    ]
}

/// Checks if a given path matches any of the provided glob ignore patterns.
pub fn should_ignore(path: &Path, patterns: &[String]) -> bool {
    let path_str = path.to_string_lossy();
    for pattern in patterns {
        if let Ok(glob_pattern) = glob::Pattern::new(pattern) {
            if glob_pattern.matches(&path_str) {
                return true;
            }
            // Also try matching against just the filename
            if let Some(filename) = path.file_name() {
                if glob_pattern.matches(&filename.to_string_lossy()) {
                    return true;
                }
            }
        }
    }
    false
}

/// Checks if a file's extension is in the scannable set (empty = scan all).
pub fn should_scan(path: &Path, extensions: &[String]) -> bool {
    if extensions.is_empty() {
        return true;
    }
    match path.extension() {
        Some(ext) => extensions.iter().any(|e| e == &ext.to_string_lossy().as_ref()),
        None => false,
    }
}

/// Loads ignore patterns from a `.clawsecignore` file, similar to `.gitignore`.
pub fn load_ignore_file(dir: &Path) -> Vec<String> {
    let ignore_path = dir.join(".clawsecignore");
    match std::fs::read_to_string(&ignore_path) {
        Ok(content) => content
            .lines()
            .filter(|line| !line.trim().is_empty() && !line.starts_with('#'))
            .map(|line| line.trim().to_string())
            .collect(),
        Err(_) => vec![],
    }
}

/// The file system watcher that detects changes and emits events.
pub struct FileWatcher {
    _watcher: RecommendedWatcher,
    config: WatchConfig,
}

impl FileWatcher {
    /// Start watching the configured directories. Calls `on_event` for each relevant file change.
    pub fn start<F>(config: WatchConfig, on_event: F) -> Result<Self, WatcherError>
    where
        F: Fn(FileChangeEvent) + Send + 'static,
    {
        let ignore_patterns = config.ignore_patterns.clone();
        let scan_extensions = config.scan_extensions.clone();

        let mut watcher = RecommendedWatcher::new(
            move |result: Result<Event, notify::Error>| {
                match result {
                    Ok(event) => {
                        let kind = match event.kind {
                            EventKind::Create(_) => Some(FileChangeKind::Created),
                            EventKind::Modify(ModifyKind::Data(_)) => {
                                Some(FileChangeKind::Modified)
                            }
                            EventKind::Modify(ModifyKind::Name(_)) => {
                                Some(FileChangeKind::Renamed)
                            }
                            EventKind::Remove(_) => Some(FileChangeKind::Deleted),
                            _ => None,
                        };

                        if let Some(kind) = kind {
                            for path in &event.paths {
                                if should_ignore(path, &ignore_patterns) {
                                    debug!("ignoring change: {}", path.display());
                                    continue;
                                }
                                if !should_scan(path, &scan_extensions) {
                                    debug!("skipping non-scannable: {}", path.display());
                                    continue;
                                }
                                info!("file change: {} ({:?})", path.display(), kind);
                                on_event(FileChangeEvent {
                                    path: path.clone(),
                                    kind: kind.clone(),
                                });
                            }
                        }
                    }
                    Err(e) => warn!("watch error: {e}"),
                }
            },
            Config::default(),
        )?;

        for path in &config.watch_paths {
            info!("watching: {}", path.display());
            watcher.watch(path, RecursiveMode::Recursive)?;
        }

        Ok(FileWatcher {
            _watcher: watcher,
            config,
        })
    }

    /// Get the current watch configuration.
    pub fn config(&self) -> &WatchConfig {
        &self.config
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn test_should_ignore_node_modules() {
        let patterns = default_ignore_patterns();
        assert!(should_ignore(
            &PathBuf::from("node_modules/foo/bar.js"),
            &patterns
        ));
        assert!(should_ignore(&PathBuf::from(".git/config"), &patterns));
        assert!(should_ignore(
            &PathBuf::from("target/debug/build"),
            &patterns
        ));
    }

    #[test]
    fn test_should_not_ignore_source_files() {
        let patterns = default_ignore_patterns();
        assert!(!should_ignore(&PathBuf::from("src/main.rs"), &patterns));
        assert!(!should_ignore(&PathBuf::from("lib/app.ts"), &patterns));
    }

    #[test]
    fn test_should_ignore_lock_files() {
        assert!(should_ignore(
            &PathBuf::from("package-lock.json"),
            &["*.lock".to_string(), "package-lock.json".to_string()]
        ));
        assert!(should_ignore(
            &PathBuf::from("yarn.lock"),
            &["*.lock".to_string()]
        ));
    }

    #[test]
    fn test_should_scan_extensions() {
        let exts = default_scan_extensions();
        assert!(should_scan(&PathBuf::from("app.ts"), &exts));
        assert!(should_scan(&PathBuf::from("lib.rs"), &exts));
        assert!(should_scan(&PathBuf::from("config.json"), &exts));
        assert!(should_scan(&PathBuf::from("config.env"), &exts));
        assert!(!should_scan(&PathBuf::from(".env"), &exts)); // dotfile with no ext
        assert!(!should_scan(&PathBuf::from("image.png"), &exts));
        assert!(!should_scan(&PathBuf::from("doc.pdf"), &exts));
    }

    #[test]
    fn test_should_scan_empty_extensions_scans_all() {
        let exts: Vec<String> = vec![];
        assert!(should_scan(&PathBuf::from("anything.xyz"), &exts));
    }

    #[test]
    fn test_custom_ignore_patterns() {
        let patterns = vec!["*.test.ts".to_string(), "coverage/**".to_string()];
        assert!(should_ignore(&PathBuf::from("app.test.ts"), &patterns));
        assert!(should_ignore(
            &PathBuf::from("coverage/lcov.info"),
            &patterns
        ));
        assert!(!should_ignore(&PathBuf::from("app.ts"), &patterns));
    }

    #[test]
    fn test_load_ignore_file_missing() {
        let patterns = load_ignore_file(&PathBuf::from("/nonexistent/dir"));
        assert!(patterns.is_empty());
    }

    #[test]
    fn test_default_config() {
        let config = WatchConfig::default();
        assert!(config.watch_paths.is_empty());
        assert!(!config.ignore_patterns.is_empty());
        assert!(!config.scan_extensions.is_empty());
    }
}
