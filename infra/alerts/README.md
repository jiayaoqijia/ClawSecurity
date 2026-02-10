# Prometheus Alerting Rules

Alerting rules for ClawSecurity API and worker infrastructure.

## Rules

| Alert             | Severity | Condition                                | For  |
|-------------------|----------|------------------------------------------|------|
| HighErrorRate     | critical | 5xx rate > 5% of total requests          | 5m   |
| SlowResponses     | warning  | p95 latency > 2 seconds                  | 5m   |
| WorkerPoolEmpty   | critical | Worker pool size = 0                     | 2m   |
| QueueDepthHigh    | warning  | Queue depth > 200 jobs                   | 10m  |
| HighMemoryUsage   | warning  | API process memory > 512 MB              | 5m   |
| ServiceDown       | critical | `up` metric = 0 (service unreachable)    | 1m   |

## Setup

1. Copy `rules.yml` into your Prometheus rules directory:

   ```bash
   cp rules.yml /etc/prometheus/rules/clawsec.yml
   ```

2. Add the rules file to your `prometheus.yml`:

   ```yaml
   rule_files:
     - "rules/clawsec.yml"
   ```

3. Configure an Alertmanager receiver (e.g. Slack, PagerDuty, email) in `alertmanager.yml`:

   ```yaml
   receivers:
     - name: clawsec-critical
       slack_configs:
         - channel: "#clawsec-alerts"
           send_resolved: true
     - name: clawsec-warning
       slack_configs:
         - channel: "#clawsec-warnings"
           send_resolved: true

   route:
     receiver: clawsec-warning
     routes:
       - match:
           severity: critical
         receiver: clawsec-critical
   ```

4. Reload Prometheus:

   ```bash
   curl -X POST http://localhost:9090/-/reload
   ```

## Grafana Integration

The `Active Alerts` panel in `infra/grafana/dashboard.json` displays current firing alerts using the `ALERTS{alertstate="firing"}` query.
