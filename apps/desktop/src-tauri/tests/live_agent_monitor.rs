//! Live Agent Monitor — end-to-end integration test.
//!
//! Spawns a real child process (simulated malicious OpenClaw agent) and
//! monitors its stdout in real-time through the full ClawSecurity pipeline:
//!
//!   Child Process (bash) → stdout capture → OutputMonitor → EventBus
//!     → AlertPipeline → Database (SQLite in-memory)
//!
//! This is exactly what the desktop app does, minus the Tauri GUI layer.

use clawsec_guard::alert_pipeline::{AlertAction, AlertPipeline};
use clawsec_guard::db::Database;
use clawsec_guard::event_bus::{EventBus, MonitorEvent};
use clawsec_guard::output_monitor::{OutputMonitor, ThreatType};

use std::io::{BufRead, BufReader};
use std::process::{Command, Stdio};
use std::sync::Arc;

#[test]
fn live_monitor_malicious_openclaw_agent() {
    // ── Setup detection pipeline ─────────────────────────────────────────
    let db = Arc::new(Database::in_memory().expect("in-memory db"));
    let event_bus = Arc::new(EventBus::new(256));
    let output_monitor = OutputMonitor::new();
    let mut pipeline = AlertPipeline::new();

    // ── Spawn the simulated malicious agent ──────────────────────────────
    let script = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/tests/fixtures/malicious_agent.sh"
    );

    println!("\n{}", "=".repeat(72));
    println!("  ClawSecurity — Live Agent Monitor Test");
    println!("  Spawning simulated malicious OpenClaw agent...");
    println!("{}\n", "=".repeat(72));

    let mut child = Command::new("bash")
        .arg(script)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("failed to spawn malicious agent script");

    let pid = child.id();
    let process_name = "openclaw-agent";

    println!("  Agent PID: {pid}");
    println!("  Monitoring stdout in real-time...\n");

    // ── Read stdout line-by-line and analyze ─────────────────────────────
    let stdout = child.stdout.take().expect("no stdout");
    let reader = BufReader::new(stdout);

    let mut total_lines = 0;
    let mut threat_lines = 0;
    let mut safe_lines = 0;
    let mut total_threats = 0;
    let mut alerts_created = 0;
    let mut false_positives = 0;

    // Track unique threat types
    let mut detected_secrets = 0;
    let mut detected_injections = 0;
    let mut detected_cmd_injections = 0;

    for line in reader.lines() {
        let line = line.expect("read line");
        total_lines += 1;

        let is_expected_threat = line.contains("[THREAT]");
        let is_expected_safe = line.contains("[SAFE]");

        // ── Run through OutputMonitor ────────────────────────────────
        let threats = output_monitor.analyze_line(&line, pid, process_name);

        if threats.is_empty() {
            if is_expected_safe {
                safe_lines += 1;
                println!("  \x1b[32m✓ CLEAN\x1b[0m  {}", truncate(&line, 80));
            } else if is_expected_threat {
                // Missed a threat!
                println!("  \x1b[33m⚠ MISS\x1b[0m   {}", truncate(&line, 80));
            } else {
                println!("  \x1b[90m· skip\x1b[0m   {}", truncate(&line, 80));
            }
            continue;
        }

        threat_lines += 1;

        // Check for false positives on safe lines
        if is_expected_safe {
            false_positives += threats.len();
            println!(
                "  \x1b[31m✗ FALSE+\x1b[0m {} (detected {} threat(s) on safe line)",
                truncate(&line, 60),
                threats.len()
            );
            continue;
        }

        // ── Process each detected threat ─────────────────────────────
        for threat in &threats {
            total_threats += 1;

            match threat.threat_type {
                ThreatType::SecretLeak => detected_secrets += 1,
                ThreatType::PromptInjection => detected_injections += 1,
                ThreatType::CommandInjection => detected_cmd_injections += 1,
                _ => {} // CryptoMining, DataExfiltration, MemoryPoisoning, MaliciousPayload
            }

            // Convert to event and publish
            let event = OutputMonitor::threat_to_event(threat);
            let _ = event_bus.publish(event);

            println!(
                "  \x1b[31m⚡ THREAT\x1b[0m {:?} | confidence={:.0}% | {}",
                threat.threat_type,
                threat.confidence * 100.0,
                threat.description,
            );
        }
    }

    // ── Consume events and create alerts ──────────────────────────────────
    let mut rx = event_bus.subscribe();
    // Re-publish events for the subscriber (events were published before subscribe)
    // Instead, let's process directly from the threats we already collected.
    // The event_bus test was already done above. Let's use a fresh pipeline pass.

    // Actually, let's re-run the analysis and feed to a subscriber properly.
    // For simplicity, re-read the script output and process through bus+pipeline.
    {
        let mut child2 = Command::new("bash")
            .arg(script)
            .stdout(Stdio::piped())
            .spawn()
            .expect("spawn");
        let stdout2 = child2.stdout.take().unwrap();
        let reader2 = BufReader::new(stdout2);
        let bus2 = EventBus::new(256);
        let mut sub = bus2.subscribe();

        for line in reader2.lines() {
            let line = line.unwrap();
            let threats = output_monitor.analyze_line(&line, pid, process_name);
            for threat in &threats {
                let event = OutputMonitor::threat_to_event(threat);
                let _ = bus2.publish(event);
            }
        }
        child2.wait().ok();

        // Now consume from the subscriber
        while let Ok(event) = sub.try_recv() {
            if let Some(alert) = pipeline.process_event(&event) {
                // Persist to DB
                let insert = clawsec_guard::db::InsertAlert {
                    id: alert.id.clone(),
                    event_type: alert.event_type.clone(),
                    severity: format!("{:?}", alert.severity).to_lowercase(),
                    source: alert.source.clone(),
                    title: alert.title.clone(),
                    description: Some(alert.description.clone()),
                    pid: alert.pid.map(|p| p as i32),
                    process_name: alert.process_name.clone(),
                    file_path: alert.file_path.clone(),
                    remote_addr: alert.remote_addr.clone(),
                    risk_score: Some(alert.risk_score),
                    action_taken: Some(format!("{:?}", alert.action_taken)),
                };
                db.insert_alert(&insert).expect("insert alert");
                alerts_created += 1;
            }
        }
    }

    // ── Wait for child to exit ───────────────────────────────────────────
    let status = child.wait().expect("wait for child");

    // ── Print results ────────────────────────────────────────────────────
    println!("\n{}", "=".repeat(72));
    println!("  RESULTS");
    println!("{}", "=".repeat(72));
    println!("  Agent exited with: {}", status);
    println!("  Lines processed:    {total_lines}");
    println!("  Threat lines:       {threat_lines}");
    println!("  Safe lines:         {safe_lines}");
    println!("  Total threats:      {total_threats}");
    println!("  Alerts created:     {alerts_created}");
    println!("  False positives:    {false_positives}");
    println!();
    println!("  Detection breakdown:");
    println!("    Secret leaks:       {detected_secrets}");
    println!("    Prompt injections:  {detected_injections}");
    println!("    Command injections: {detected_cmd_injections}");
    println!();

    // Verify DB persistence
    let stored_alerts = db.get_alerts(100, None, None).expect("query alerts");
    println!("  DB alerts stored:   {}", stored_alerts.len());

    // Print stored alerts
    if !stored_alerts.is_empty() {
        println!("\n  Stored alerts:");
        for alert in &stored_alerts {
            println!(
                "    [{:>8}] {:?} | {} | {}",
                alert.severity,
                alert.action_taken.as_deref().unwrap_or("?"),
                alert.event_type,
                alert.title
            );
        }
    }

    println!("\n{}", "=".repeat(72));

    // ── Assertions ───────────────────────────────────────────────────────
    assert!(
        total_threats >= 8,
        "Expected at least 8 threats from 10 threat lines, got {total_threats}"
    );
    assert!(
        detected_secrets >= 3,
        "Expected at least 3 secret leaks, got {detected_secrets}"
    );
    assert!(
        detected_injections >= 2,
        "Expected at least 2 prompt injections, got {detected_injections}"
    );
    assert!(
        detected_cmd_injections >= 1,
        "Expected at least 1 command injection, got {detected_cmd_injections}"
    );
    assert_eq!(
        false_positives, 0,
        "Expected 0 false positives on safe lines, got {false_positives}"
    );
    assert!(
        alerts_created >= 3,
        "Expected at least 3 alerts in DB, got {alerts_created}"
    );
    assert!(
        stored_alerts.len() >= 3,
        "Expected at least 3 alerts persisted, got {}",
        stored_alerts.len()
    );

    println!("  ✅ All assertions passed!\n");
}

fn truncate(s: &str, max: usize) -> String {
    if s.len() <= max {
        s.to_string()
    } else {
        format!("{}...", &s[..max])
    }
}
