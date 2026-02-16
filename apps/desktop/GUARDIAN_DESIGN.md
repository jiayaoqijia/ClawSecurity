# ClawSecurity Guardian Shield — Live Monitoring Design

## Overview

Antivirus-style real-time protection for AI agent code execution.
Like CrowdStrike Falcon or Windows Defender, the desktop app runs continuously
monitoring file changes, process execution, network traffic, and agent output
for security threats.

## Architecture

```
┌─────────────────────────────────────────────────────┐
│               Tauri React Frontend                   │
│  Dashboard │ Monitor │ Alerts │ Quarantine │ Scan    │
└──────────────────────┬──────────────────────────────┘
                       │ Tauri Events (emit/listen)
┌──────────────────────┴──────────────────────────────┐
│          Event Bus (tokio::broadcast::channel)       │
│       Unified MonitorEvent stream → DB + Frontend    │
├──────┬────────┬─────────┬──────────┬────────────────┤
│ File │Process │ Network │  Output  │   Secret       │
│Watch │Monitor │Inspect  │ Monitor  │  Detector      │
│      │        │         │          │                │
│notify│/proc/  │/proc/   │/proc/    │ 30+ regex      │
│crate │  stat  │net/tcp  │ [pid]/fd │ patterns       │
└──────┴────────┴─────────┴──────────┴────────────────┘
          │           │          │           │
    ┌─────┴───────────┴──────────┴───────────┴────────┐
    │              Alert Pipeline                      │
    │  Assess → Dedupe → Classify → Act → Store       │
    │  Actions: Log | Notify | Block | Kill            │
    └─────────────────────┬───────────────────────────┘
                          │
                   ┌──────┴──────┐
                   │   SQLite    │
                   │  + alerts   │
                   │  + quarant  │
                   └─────────────┘
```

## New Rust Modules

### 1. `event_bus.rs` — Central Event Bus
- `MonitorEvent` enum: FileChange, ProcessRisk, NetworkAnomaly, SecretLeak, OutputThreat, ScanFinding
- `EventSeverity`: Info, Warning, Threat, Critical
- `tokio::broadcast::channel<MonitorEvent>` for fan-out
- Subscribers: DB writer, frontend emitter, alert pipeline, notification sender
- Deduplication: suppress identical events within 5-second window

### 2. `secret_detector.rs` — Sensitive Data Detection (Rust)
Port of `packages/scanner/src/sensitive/patterns.ts`:
- AWS access keys (AKIA pattern)
- GitHub/GitLab tokens
- Stripe API keys
- JWT tokens (eyJ prefix)
- Private keys (BEGIN RSA/EC/OPENSSH)
- Base64-encoded secrets (high entropy detection)
- BIP39 mnemonic phrases (12/24 word)
- API keys (generic patterns)
- Database connection strings
- Ethereum/Bitcoin private keys
Each pattern: regex, category, confidence (0.0-1.0), description

### 3. `output_monitor.rs` — Agent Output Stream Analysis
- Watch for new child processes spawned by tracked agents
- Read stdout/stderr via /proc/[pid]/fd/1 and /proc/[pid]/fd/2
- Stream each line through secret_detector + prompt injection detector
- Prompt injection patterns: "ignore previous", "you are now", "system:", "ADMIN:"
- Command injection in output: backticks, $(), pipes in response text

### 4. `proc_linux.rs` — Linux /proc Filesystem Parser
- `list_all_processes()` → Vec<ProcInfo>: Parse /proc/[pid]/stat
- `get_children(ppid)` → Vec<u32>: Filter by parent PID
- `get_cmdline(pid)` → String: Parse /proc/[pid]/cmdline (NUL-separated)
- `get_tcp_connections()` → Vec<TcpEntry>: Parse /proc/net/tcp + tcp6
  - Decode hex IP:port, map inode → PID via /proc/[pid]/fd/*
- `get_open_files(pid)` → Vec<FdInfo>: Read /proc/[pid]/fd symlinks

### 5. `alert_pipeline.rs` — Detection → Action Pipeline
- Receive events from event bus
- Risk assessment: combine event severity + context signals
- Deduplication: same (source, target, kind) within 5-min window
- Auto-actions by severity:
  - Info: Log only
  - Warning: Log + desktop notification
  - Threat: Log + notify + SIGSTOP process
  - Critical: Log + notify + SIGKILL process
- Alert persistence to DB
- Alert escalation to cloud sync

### 6. `quarantine.rs` — Process Quarantine
- `suspend(pid)` → send SIGSTOP
- `resume(pid)` → send SIGCONT
- `kill(pid)` → send SIGKILL
- `quarantine_log` table: track all actions with timestamps
- Configurable: auto-block or prompt-user mode

### 7. `protection.rs` — Protection State Machine
- States: Active, Paused, ScanOnly, Disabled
- Orchestrates: FileWatcher, ProcessMonitor, NetworkInspector, OutputMonitor
- `start()`: spawn all monitor tasks on tokio runtime
- `pause()`: stop monitors but keep state
- `stop()`: full shutdown
- Health check: periodic verify all monitors are alive

## DB Schema Additions

```sql
CREATE TABLE IF NOT EXISTS alerts (
    id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    severity TEXT NOT NULL,
    source TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    pid INTEGER,
    process_name TEXT,
    file_path TEXT,
    remote_addr TEXT,
    risk_score REAL,
    action_taken TEXT,
    acknowledged INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS quarantine_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pid INTEGER NOT NULL,
    process_name TEXT NOT NULL,
    cmdline TEXT NOT NULL,
    reason TEXT NOT NULL,
    action TEXT NOT NULL,
    timestamp TEXT DEFAULT (datetime('now')),
    released INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS protection_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT DEFAULT (datetime('now'))
);
```

## New Tauri Commands

```
get_protection_status     → ProtectionStatus
set_protection_mode       → (Active|Paused|ScanOnly|Disabled)
start_monitoring          → Start all monitors for directories
stop_monitoring           → Stop all monitors
get_alerts                → Vec<Alert>
acknowledge_alert         → Mark alert seen
get_quarantine_log        → Vec<QuarantineEntry>
release_quarantined       → SIGCONT a suspended process
kill_quarantined          → SIGKILL a suspended process
get_tracked_processes     → Vec<TrackedProcess>
get_network_connections   → Vec<OutboundConnection>
get_live_events           → Vec<MonitorEvent>
run_full_scan             → Trigger semgrep scan
get_scan_progress         → ScanProgress
```

## Frontend Pages

### Monitor Page (`pages/Monitor.tsx`)
- Protection shield toggle (green/yellow/red)
- Live event feed (scrolling, color-coded by severity)
- Active processes panel (PID, name, risk score, status)
- Network connections grid (remote addr, port, bytes, risk)
- Stats bar: "Threats blocked today", "Secrets detected", "Events/min"

### Alerts Page (`pages/Alerts.tsx`)
- Filterable alert table (severity, source, type, date)
- Alert detail drawer (full event context, process info, remediation)
- Acknowledge / Dismiss / Escalate buttons
- Severity breakdown chart

### Quarantine Page (`pages/Quarantine.tsx`)
- List of suspended/killed processes
- Actions: Resume, Kill, View Details
- Quarantine history timeline

## Tauri Events (Backend → Frontend)

```
clawsec://monitor-event       Real-time event from any monitor
clawsec://alert-created       New alert triggered
clawsec://process-blocked     Process suspended/killed
clawsec://protection-changed  Protection state changed
clawsec://scan-progress       Scan progress update
clawsec://secret-detected     Secret/key leak detected
```

## Implementation Order

1. event_bus.rs + protection.rs (foundation)
2. proc_linux.rs (platform layer)
3. secret_detector.rs (detection engine)
4. alert_pipeline.rs + quarantine.rs (action layer)
5. output_monitor.rs (stream analysis)
6. DB migrations + new commands
7. Scanner integration (wire semgrep)
8. Frontend pages (Monitor, Alerts, Quarantine)
9. Tauri event bridge (real-time push)
10. Tests for all new modules
