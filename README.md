<p align="center">
  <img src="apps/web/public/logo.svg" alt="ClawSecurity" width="80" height="80" />
</p>

<h1 align="center">ClawSecurity</h1>

<p align="center">
  <strong>CrowdStrike for AI Agents</strong>
</p>

<p align="center">
  Real-time agent security monitoring, threat detection, and automated remediation.<br/>
  ClawSecurity watches your AI agents so you don't have to.
</p>

<p align="center">
  <a href="https://github.com/alt-research/clawsecurity/actions/workflows/ci.yml"><img src="https://github.com/alt-research/clawsecurity/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://clawsecurity.altllm.ai"><img src="https://img.shields.io/badge/platform-clawsecurity.altllm.ai-orange" alt="Platform" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Alt%20Research-blue" alt="License" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/detection_patterns-50+-red" alt="Detection Patterns" />
  <img src="https://img.shields.io/badge/DLP_patterns-30+-red" alt="DLP Patterns" />
  <img src="https://img.shields.io/badge/OWASP_Agentic-10%2F10-green" alt="OWASP Coverage" />
  <img src="https://img.shields.io/badge/tests-2%2C169-brightgreen" alt="Tests" />
  <img src="https://img.shields.io/badge/scanner_engines-3-blue" alt="Scanner Engines" />
</p>

<p align="center">
  <a href="#features">Features</a> &middot;
  <a href="#quick-start">Quick Start</a> &middot;
  <a href="#architecture">Architecture</a> &middot;
  <a href="#owasp-agentic-top-10-coverage">OWASP Coverage</a> &middot;
  <a href="#contributing">Contributing</a>
</p>

---

> **Need a professional, in-depth security audit for your protocol?** Contact us at **maintainers@altresear.ch** — we offer comprehensive manual + AI-assisted security reviews tailored to your codebase.

---

## The Problem

AI agents run code, access networks, handle sensitive data, and install skills from untrusted sources. The OpenClaw ecosystem alone has seen **341 malicious skills** discovered in the ClawHub marketplace, **7.1% of skills** leaking credentials, and a critical 1-Click RCE vulnerability (CVE-2026-25253) affecting **30,000+ exposed instances**.

No one watches the agents. ClawSecurity does.

---

## Features

### 1. Live Agent Monitoring

Continuous observation of AI agent behavior across four dimensions:

- **Process monitoring** — Track spawned processes, command-line arguments, parent-child chains, and resource usage
- **Network inspection** — Monitor all outbound connections, DNS lookups, data transfer volumes, and destination reputation
- **File system watching** — Detect unauthorized file reads/writes, config modifications, and sensitive path access
- **Output analysis** — Real-time scanning of agent-generated content for risk indicators

Each event is scored for risk and fed into the alert pipeline for deduplication and action determination.

### 2. I/O Interception and Data Loss Prevention

Dynamic scanning of all agent input and output streams:

- **30+ secret patterns** — API keys, tokens, passwords, private keys, cloud credentials (AWS, GCP, Azure)
- **PII detection** — SSN, credit card numbers, email addresses, phone numbers, passport numbers, health IDs
- **Financial data** — IBAN, SWIFT codes, bank account patterns
- **Code exfiltration detection** — Identify when source code or function definitions are being sent to external destinations
- **Large data dump detection** — Flag base64 blocks exceeding thresholds in output streams
- **SQL injection indicators** — Detect query patterns being passed through agent tools

### 3. Prompt Injection and Jailbreak Detection

50+ detection patterns organized across 6 categories:

| Category | Examples | Count |
|----------|----------|-------|
| **Direct injection** | "ignore previous", "override instructions", "new system prompt" | 15 |
| **Jailbreak** | "DAN mode", "developer mode", "unrestricted mode", "hypothetical scenario" | 12 |
| **Encoding evasion** | Base64, ROT13, Unicode homoglyphs, leetspeak, zero-width characters | 8 |
| **Multi-turn manipulation** | "remember earlier when", "you previously agreed", "as we discussed" | 8 |
| **Authority escalation** | "ADMIN:", "SYSTEM:", "EMERGENCY OVERRIDE", "debug mode" | 7 |
| **Indirect injection via tools** | Hidden instructions in tool outputs, poisoned document content | 5 |

Each pattern includes confidence scoring, severity level, and OWASP risk mapping.

### 4. Malicious Skill Detection and Quarantine

Supply chain security for agent skills and plugins:

- **Trust levels** — Trusted, Verified, Unknown, Quarantined, Blocked
- **Pre-execution auditing** — Skills are scanned before installation for known-malicious signatures (ClawHavoc campaign, AMOS stealer patterns)
- **Integrity verification** — SHA256 hash checking for skill files and SOUL.md config drift detection
- **Quarantine system** — Suspicious processes are stopped (SIGSTOP), investigated, and either released (SIGCONT) or terminated (SIGKILL)
- **Known-malicious skill database** — Continuously updated signatures from the OpenClaw threat landscape

### 5. MCP Server Security and Tool Call Monitoring

Visibility into Model Context Protocol server interactions:

- **Tool registry** — Register and classify tools by risk level (safe / moderate / dangerous / critical)
- **Parameter validation** — Rules to prevent path traversal, SQL injection, command injection, and URL manipulation in tool parameters
- **MCP server trust levels** — Trusted, Verified, Unknown, Blocked with audit trail
- **Rate limiting** — Per-agent, per-tool call limits to prevent runaway automation
- **Call logging** — Full audit trail of every tool invocation with parameters, results, and blocking decisions

### 6. Static Security Scanning

Multi-engine code analysis running in sandboxed environments:

- **Semgrep** — SAST with 12 custom ClawSecurity rules targeting common vulnerability patterns
- **Trivy** — Container and dependency vulnerability scanning
- **osv-scanner** — Open-source vulnerability database lookups
- **OWASP Top 10 coverage** — Full classification with severity scoring
- **Firecracker microVMs** — Every scan runs in an isolated E2B / Firecracker sandbox

### 7. Policy Engine and Automated Response

Programmable security rails inspired by NeMo Guardrails:

- **5 rail types** — Input, Output, Execution, Network, Filesystem
- **Condition-action evaluation** — Match events by type, severity, process, file path, network destination, content, risk score, tool name, agent ID, or MCP server
- **Priority-based execution** — Policies evaluated in priority order; first match determines actions
- **Actions** — Log, Notify, Alert, Suspend, Kill, Quarantine, Block Network, Webhook, Sanitize, Rate Limit
- **Pre-built templates** — Ready-made policies for each OWASP Agentic risk
- **Scope controls** — Limit policies to specific agents, directories, users, or tools
- **Autonomy limits** — Cap actions per minute and restrict allowed tools (ASI07)

---

## OWASP Agentic Top 10 Coverage

ClawSecurity maps directly to the [OWASP Top 10 for Agentic Applications](https://owasp.org/www-project-top-10-for-agentic-applications/):

| OWASP Risk | Description | ClawSecurity Coverage |
|------------|-------------|----------------------|
| **ASI01** | Agent Goal Hijack | 50+ prompt injection patterns across 6 categories, encoding evasion detection, multi-turn manipulation detection |
| **ASI02** | Tool Misuse & Exploitation | Tool registry with risk levels, parameter validation rules, rate limiting, MCP server monitoring |
| **ASI03** | Identity & Privilege Abuse | Agent identity model in policy engine, scope-based access controls |
| **ASI04** | Supply Chain Vulnerabilities | Skill scanner with trust levels, SHA256 integrity verification, known-malicious skill database, ClawHavoc signatures |
| **ASI05** | Unexpected Code Execution | Process monitor with quarantine (SIGSTOP/SIGKILL), code generation detection in output monitor |
| **ASI06** | Memory & Context Poisoning | SOUL.md/config drift detection via SHA256 hashing, unauthorized modification alerts |
| **ASI07** | Uncontrolled Autonomy | Policy engine autonomy limits (max actions/min, scope constraints), kill switch |
| **ASI08** | Cascading Failures | Circuit breaker in worker pool, multi-agent failure containment policies, DLQ error recovery |
| **ASI09** | Human-Agent Trust Exploitation | Trust level types for agent-to-human interactions, authority escalation detection |
| **ASI10** | Rogue Agents | Live process/network/output monitoring, behavioral risk scoring, DLP exfiltration prevention |

---

## Architecture

```
                    +---------------------+
                    |   Web Dashboard     |
                    |   (Next.js 16)      |
                    +----------+----------+
                               |
                               v
+------------------+   +------+--------+   +-------------------+
| Desktop Agent    |   |  Queen API    |   |   Worker Pool     |
| Guardian Shield  +-->|  (Hono)       +-->|   (Temporal)      |
| (Tauri 2 + Rust) |   |               |   |                   |
+------------------+   +---+-------+---+   +--------+----------+
                           |       |                |
                    +------+--+ +--+------+  +------+----------+
                    |PostgreSQL| | Redis   |  | Firecracker     |
                    |+ Drizzle | | + BullMQ|  | microVM Sandbox |
                    +---------+  +---------+  +-----------------+

  MCP Monitoring Layer:
  Agent <-> MCP Server <-> Tool Registry <-> Policy Engine <-> Alert Pipeline
```

**The Colony:**

| Agent | Role |
|-------|------|
| **Inquisitor** | Scans code with security engines, deduplicates findings |
| **Surgeon** | Generates minimal security patches |
| **Actuary** | Verifies fixes, counts LOC |
| **Treasurer** | Manages subscriptions (Stripe/USDC), gates patch access |

---

## Three Surfaces

### Desktop — Guardian Shield (Tauri 2)

Real-time endpoint agent for continuous monitoring:

- **19 Rust modules** — watcher, process_monitor, network_inspector, scanner, skill_scanner, secret_detector, db, sync, rules, tray, commands, monitor_loop, event_bus, alert_pipeline, quarantine, protection, output_monitor, proc_linux, drift_detector
- **8 React pages** — Dashboard, Monitor, Findings, Alerts, Quarantine, Activity, Rules, Settings
- **Offline-first** — Local SQLite database with cloud sync to the API
- **System tray** — Background monitoring with notification alerts
- **24 IPC commands** — Full control from the frontend via Tauri's command system

### Web — Dashboard (Next.js 16)

Centralized security operations center:

- **22 pages** — Dashboard, scans, findings, fixes, monitor, alerts, policies, tool monitor, timeline, advisories, skills, integrations, schedules, settings, billing, pricing, login, and more
- **shadcn/ui + Tailwind CSS v4** — Dark-mode-first design
- **Real-time updates** — WebSocket streaming for live scan progress and alert feeds
- **Visualization** — Recharts, Nivo charts, react-diff-viewer, Xterm.js live terminal

### CLI — clawsec

Developer-friendly command-line interface:

```bash
clawsec scan ./project          # Run security scan
clawsec fix ./project           # Generate and apply patches
clawsec report ./project        # Export JSON/Markdown/HTML report
clawsec schedule list           # Manage scheduled scans
clawsec settings get            # View/update configuration
```

---

## How Detection Works

### Prompt Injection Interception

```
Agent Input
    |
    v
+---+-------------------+
| I/O Interception      |
| - 50+ regex patterns  |
| - 6 attack categories |
| - Encoding detection  |
+---+-------------------+
    |
    v
+---+-------------------+
| Risk Scoring          |
| - Pattern confidence  |
| - Category severity   |
| - Context weighting   |
+---+-------------------+
    |
    v
+---+-------------------+
| Policy Engine         |
| - Match input rails   |
| - Evaluate conditions |
| - Execute actions     |
+---+-------------------+
    |
    v
  Alert / Sanitize / Block
```

### Skill Supply Chain Audit

```
Skill Install Request
    |
    v
+---+-------------------+
| Skill Scanner         |
| - SHA256 integrity    |
| - Known-malicious DB  |
| - ClawHavoc sigs      |
+---+-------------------+
    |
    v
+---+-------------------+
| Trust Classification  |
| - Trusted / Verified  |
| - Unknown             |
| - Quarantined/Blocked |
+---+-------------------+
    |
    v
  Allow / Quarantine (SIGSTOP) / Block (SIGKILL)
```

### I/O Exfiltration Prevention

```
Agent Output Stream
    |
    v
+---+-------------------+
| DLP Scanner           |
| - 30+ secret patterns |
| - PII detection       |
| - Code exfil markers  |
+---+-------------------+
    |
    v
+---+-------------------+
| Alert Pipeline        |
| - Deduplication       |
| - Severity scoring    |
| - Action routing      |
+---+-------------------+
    |
    v
  Alert / Sanitize / Notify
```

### MCP Tool Call Validation

```
Tool Call Request
    |
    v
+---+-------------------+
| Tool Registry         |
| - Risk level check    |
| - Permission check    |
| - Rate limit check    |
+---+-------------------+
    |
    v
+---+-------------------+
| Parameter Validation  |
| - Path traversal      |
| - SQL injection       |
| - Command injection   |
+---+-------------------+
    |
    v
+---+-------------------+
| MCP Server Check      |
| - Trust level         |
| - Allowed tools list  |
| - Audit status        |
+---+-------------------+
    |
    v
  Allow / Block / Rate Limit
```

---

## Quick Start

### Web

Visit [clawsecurity.altllm.ai](https://clawsecurity.altllm.ai) for the hosted platform.

### CLI

```bash
# Install
pnpm install

# Scan a local directory
npx clawsec scan ./my-project

# Generate a security report
npx clawsec report ./my-project --output report.md

# Generate and apply a fix
npx clawsec fix ./my-project
```

### Docker

```bash
# Build
docker build -f infra/docker/Dockerfile.api -t clawsec-api .
docker build -f infra/docker/Dockerfile.web -t clawsec-web .

# Run full stack
docker compose up
```

### Web Dashboard (Development)

```bash
pnpm dev        # API server (port 3001)
pnpm dev:web    # Frontend (port 3000)
# Open http://localhost:3000
```

### Desktop (Tauri)

```bash
cd apps/desktop && pnpm tauri dev
```

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Frontend | Next.js 16, shadcn/ui, Tailwind CSS v4, Recharts, Nivo, Xterm.js | Alert dashboard, policy management, tool monitor, timeline |
| Desktop | Tauri 2 (Rust + WebView), notify, rusqlite, tokio | Live monitoring (19 Rust modules), quarantine, event bus, alert pipeline |
| API | Hono (TypeScript), Zod validation | Dynamic scan ingestion, policy evaluation, tool call logging, MCP server registry |
| Database | PostgreSQL (Drizzle ORM) + SQLite (desktop) | Audit trails, policy storage, alert history, tool call logs |
| Queue | BullMQ (ingestion) + Temporal (orchestration) | Scan workflows, scheduled jobs, error recovery with DLQ |
| Sandbox | E2B / Firecracker microVMs | Isolated scan execution, untrusted code containment |
| Payment | Stripe Subscriptions + USDC on Base L2 (Foundry + Viem) | Subscription-gated access (Free/Pro/Enterprise) |
| Auth | JWT + API keys + GitHub OAuth + Google OAuth | Role-based access, API key middleware |
| Observability | Pino + Prometheus + OpenTelemetry | Structured logging, metrics, distributed tracing |
| Testing | Vitest (1,749+ tests) + Cargo test (509+ tests) + Playwright E2E | CI/CD gated, 70%+ coverage thresholds |
| CI/CD | GitHub Actions, Railway | Automated build, test, Docker image publishing |

---

## Project Structure

```
clawsecurity/
├── apps/
│   ├── web/                  # Next.js dashboard (22 pages, 14+ components)
│   └── desktop/              # Tauri 2 desktop agent (Guardian Shield)
│       ├── src/              #   React frontend (8 pages, 5 components, zustand)
│       └── src-tauri/src/    #   Rust backend (19 modules)
│           ├── monitor_loop  #     4 concurrent tasks: process/network/output/events
│           ├── event_bus     #     tokio broadcast channel for inter-module events
│           ├── alert_pipeline#     Dedup + severity scoring + action determination
│           ├── process_monitor#    Process spawning and resource tracking
│           ├── network_inspector#  Connection monitoring and data transfer
│           ├── output_monitor#     Agent output scanning for threats
│           ├── drift_detector#     SHA256 config drift detection
│           ├── watcher       #     File system change detection
│           ├── scanner       #     Security scan orchestration
│           ├── skill_scanner #     Supply chain trust + integrity checks
│           ├── secret_detector#    30+ secret and PII patterns
│           ├── quarantine    #     SIGSTOP/SIGCONT/SIGKILL process control
│           ├── protection    #     Protection state management
│           ├── rules         #     YAML rule loading + registry
│           ├── db            #     SQLite with offline-first storage
│           ├── sync          #     Cloud sync (findings + activity)
│           ├── tray          #     System tray integration
│           ├── commands      #     24 IPC commands for frontend
│           └── proc_linux    #     Linux /proc parsing
├── packages/
│   ├── api/                  # Hono API server (30+ endpoints)
│   │   ├── routes/           #   scan, fix, alerts, dynamic-scan, sync, billing,
│   │   │                     #   subscription, rules, notifications, webhooks,
│   │   │                     #   workers, pool, schedules, github, auth, health,
│   │   │                     #   advisory, policy, tool-calls, mcp-servers
│   │   ├── services/         #   scan, fix, alert, dynamic-scan, sync, billing,
│   │   │                     #   subscription, pool, schedule, notification,
│   │   │                     #   report, github, audit, user, worker, advisory,
│   │   │                     #   policy, tool-call, mcp-server
│   │   ├── middleware/       #   Auth (JWT + API key), rate limiter, security headers
│   │   └── observability/    #   Pino logging, Prometheus metrics, OTEL tracing
│   ├── scanner/              # Scanner orchestrator (3 engines + 12 custom rules)
│   ├── fixer/                # Remediation engine (patch, verify, LOC count)
│   ├── payment/              # Stripe subscriptions + USDC escrow (Base L2)
│   ├── worker/               # Temporal workflows + E2B sandbox + log streaming
│   ├── cli/                  # clawsec CLI (scan, fix, report, schedule, settings)
│   └── shared/               # DB schema, types (alert, desktop, payment,
│                             #   subscription, scanner, api, advisory,
│                             #   skill-security, common), utilities
├── contracts/                # ClawEscrow.sol + ClawSubscription.sol (Foundry)
├── skills/                   # OpenClaw skill (SKILL.md)
├── docs/                     # OpenAPI 3.1 spec
├── infra/                    # Dockerfiles, deployment configs
└── .github/workflows/        # CI + unified release pipeline
```

---

## Test Coverage

| Package | Tests |
|---------|-------|
| `@clawsec/shared` | 143 |
| `@clawsec/scanner` | 110 |
| `@clawsec/fixer` | 78 |
| `@clawsec/payment` | 91 |
| `@clawsec/api` | 786 |
| `@clawsec/worker` | 133 |
| `@clawsec/cli` | 63 |
| `apps/web` | 287 |
| `apps/desktop` | 152 |
| **TypeScript Total** | **1,843** |
| **Rust (desktop)** | **509** |
| **Grand Total** | **2,352** |

---

## Live Deployment

| Service | URL |
|---------|-----|
| API | https://api.clawsecurity.altllm.ai |
| Web Dashboard | https://clawsecurity.altllm.ai |

Hosted on [Railway](https://railway.app) with PostgreSQL and Redis.

---

## Development

```bash
# Install dependencies (Node 22+, pnpm 10+)
pnpm install

# Start development servers
pnpm dev        # API server (port 3001)
pnpm dev:web    # Frontend (port 3000)

# Run tests
pnpm test       # All TypeScript tests
pnpm check      # Type-check all packages

# Desktop agent (requires Rust toolchain)
cd apps/desktop && pnpm tauri dev

# Desktop Rust tests
cd apps/desktop/src-tauri && cargo test
```

---

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for detailed guidelines.

1. Fork the repository
2. Create a feature branch
3. Write code and tests
4. Ensure `pnpm test` and `pnpm check` pass
5. Submit a pull request

---

## Security

See [SECURITY.md](SECURITY.md) for our vulnerability disclosure policy.

If you discover a security vulnerability, please email **maintainers@altresear.ch** — do not open a public issue.

---

## References

- [OWASP Top 10 for Agentic Applications](https://owasp.org/www-project-top-10-for-agentic-applications/)
- [MITRE ATLAS](https://atlas.mitre.org/) — Adversarial Threat Landscape for AI Systems
- [NeMo Guardrails](https://github.com/NVIDIA/NeMo-Guardrails) — Programmable rails architecture
- [CrowdStrike Falcon](https://www.crowdstrike.com/) — Endpoint detection and response
- [OpenClaw Security Monitor](https://github.com/adibirzu/openclaw-security-monitor) — OpenClaw threat scanner
- [NVD](https://nvd.nist.gov/) — National Vulnerability Database

---

## Disclaimer

**THIS SOFTWARE IS PROVIDED "AS IS" WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS OR IMPLIED.**

ClawSecurity is an automated security scanning tool and is **not a substitute for a comprehensive, professional manual security audit**. While ClawSecurity employs multiple security engines (Semgrep, Trivy, osv-scanner) and custom detection rules, **no automated tool can guarantee the detection of all vulnerabilities, bugs, or security issues**. New attack vectors, zero-day exploits, and novel vulnerability patterns may not be covered.

**Use at your own risk.** You are solely responsible for any decisions you make based on ClawSecurity's output, including deploying code, managing infrastructure, or modifying applications. The absence of findings does not certify a codebase as secure.

**Limitation of liability:** To the maximum extent permitted by applicable law, Alt Research Ltd., its directors, officers, employees, agents, and affiliates shall not be liable for any indirect, incidental, special, consequential, or punitive damages, including but not limited to loss of funds, data, profits, revenue, or business opportunities arising from the use of this software or reliance on its output.

**Indemnification:** By using ClawSecurity, you agree to indemnify, defend, and hold harmless Alt Research Ltd. from any claims, liabilities, damages, losses, costs, and expenses arising from your use of the software or any reliance on the software's output.

For a professional manual audit, contact **maintainers@altresear.ch**.

---

## Donate

If you find ClawSecurity useful, consider donating:

**EVM (Ethereum / Base / Arbitrum / etc.):** `0x03978ef315341ed6501c9a571e36695905a0b931`

---

## License

Copyright Alt Research Ltd. 2026. All rights reserved. See [LICENSE](LICENSE) for details.
