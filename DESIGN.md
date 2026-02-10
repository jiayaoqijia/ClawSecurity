# ClawSecurity: The "Ant Colony" Architecture

> Free security scanning for OpenClaw agents/users. Subscription-based remediation: Free / Pro ($19/mo) / Enterprise ($99/mo) via Stripe and USDC on Base L2.

## 1. Security Arsenal (Tools, Repos & Databases)

### A. Agent-Specific Security (OpenClaw Defenders)

| Tool | Repo | Purpose |
|------|------|---------|
| **openclaw-security-monitor** | [adibirzu/openclaw-security-monitor](https://github.com/adibirzu/openclaw-security-monitor) | 32-point threat scanner for ClawHavoc, AMOS, CVE-2026-25253. Bash + Node dashboard |
| **Cisco Skill Scanner** | [cisco-ai-defense/skill-scanner](https://github.com/cisco-ai-defense/skill-scanner) | Static + behavioral + LLM-assisted analysis of AI agent skills |
| **Garak** (NVIDIA) | [NVIDIA/garak](https://github.com/NVIDIA/garak) | LLM vulnerability scanner. 100+ attack modules, prompt injection, data extraction |
| **Promptfoo** | [promptfoo/promptfoo](https://github.com/promptfoo/promptfoo) | Agent red-teaming CLI. OWASP/NIST/MITRE ATLAS compliance mapping, MCP testing |
| **PyRIT** (Microsoft) | [Azure/PyRIT](https://github.com/Azure/PyRIT) | Multi-turn adversarial orchestration for GenAI red-teaming |
| **Giskard** | [Giskard-AI/giskard](https://github.com/Giskard-AI/giskard) | AI quality testing: hallucination detection, security loopholes |
| **Lakera Guard** | [lakera.ai](https://lakera.ai) | Prompt injection firewall API (commercial, free tier) |
| **Buttercup** (Trail of Bits) | GitHub | AI-powered vulnerability finder + fixer. 2nd place DARPA AIxCC |
| **Anamorpher** (Trail of Bits) | GitHub | Detects data-theft prompts hidden in downscaled images |
| **CAI** (Alias Robotics) | [aliasrobotics/cai](https://github.com/aliasrobotics/cai) | Cybersecurity AI framework. Top-10 in Dragos OT CTF 2025 |

### B. Code Scanners (SAST/DAST Engines)

| Tool | Repo | Purpose |
|------|------|---------|
| **Semgrep** | [semgrep/semgrep](https://github.com/semgrep/semgrep) | Best overall SAST. Custom rules for OpenClaw patterns. Python/JS/Go/TS |
| **Bandit** | [PyCQA/bandit](https://github.com/PyCQA/bandit) | Python-specific security linter |
| **CodeQL** | [github/codeql](https://github.com/github/codeql) | Semantic code analysis. GitHub-native, multi-language |
| **Bearer** | [Bearer/bearer](https://github.com/Bearer/bearer) | SAST for data flow + sensitive data detection |
| **Trivy** | [aquasecurity/trivy](https://github.com/aquasecurity/trivy) | All-in-one: vuln scanning, IaC, SBOM, container, filesystem |
| **Nuclei** | [projectdiscovery/nuclei](https://github.com/projectdiscovery/nuclei) | Template-based vulnerability scanner. Massive community templates |
| **Slither** | [crytic/slither](https://github.com/crytic/slither) | Solidity/smart contract static analysis (for crypto components) |
| **SonarQube Community** | [SonarSource/sonarqube](https://github.com/SonarSource/sonarqube) | 10k+ stars. Continuous code quality. LGPL-3.0 |
| **SecureCodeBox** | [secureCodeBox/secureCodeBox](https://github.com/secureCodeBox/secureCodeBox) | Kubernetes-native scan orchestration. 15+ scanner integrations |

### C. Dependency & Supply Chain Scanners

| Tool | Repo | Purpose |
|------|------|---------|
| **osv-scanner** | [google/osv-scanner](https://github.com/google/osv-scanner) | Google's OSV database frontend. Best API for open-source vulns |
| **Grype** | [anchore/grype](https://github.com/anchore/grype) | Container + filesystem vulnerability scanner |
| **Safety** | [pyupio/safety](https://github.com/pyupio/safety) | Python dependency vulnerability checker. 1.9k stars |
| **Slither-MCP** (Trail of Bits) | GitHub | LLM-augmented smart contract analysis via MCP |

### D. Vulnerability Databases

| Source | URL | Purpose |
|--------|-----|---------|
| **OSV.dev** | [osv.dev](https://osv.dev) | Best API for open-source package vulns (Python, JS, Go) |
| **GitHub Advisory DB** | [github.com/advisories](https://github.com/advisories) | Most up-to-date package vulnerability source |
| **Trickest CVE** | [trickest/cve](https://github.com/trickest/cve) | Auto-aggregated CVEs with PoCs. 7.5k stars |
| **OWASP Top 10 for LLMs** | [owasp.org](https://owasp.org/www-project-top-10-for-large-language-model-applications/) | Rulebook for agent-specific vulnerabilities |
| **Anthropic Red Team Zero-Days** | [red.anthropic.com](https://red.anthropic.com/2026/zero-days/) | 500+ high-severity zero-days discovered by Claude in open-source |

### D.1 Anthropic Zero-Day Intelligence Feed

Anthropic's red team disclosed 500+ high-severity zero-day vulnerabilities discovered by Claude Opus 4.6 in open-source software. These represent a new class of AI-discovered vulnerabilities that traditional fuzzers miss.

**Known Vulnerability Patterns (sourced from Anthropic disclosure):**

| Target | Vuln Type | Pattern | Detection Rule |
|--------|-----------|---------|----------------|
| **GhostScript** | Stack bounds check bypass | Incomplete fix propagation -- patch applied in `gstype1.c` but missing in `gdevpsfx.c` | `incomplete-bounds-fix`: Detect functions with sibling implementations missing matching bounds checks |
| **OpenSC** | Buffer overflow | Successive `strcat` on fixed 4096-byte buffer without length validation | `unsafe-strcat-chain`: Flag consecutive `strcat` calls without `sizeof`/`strlen` guards |
| **CGIF** | LZW compression buffer overflow | Assumption that compressed output ≤ input size; LZW dictionary resets cause expansion | `compression-size-assumption`: Flag buffers sized to input when output uses variable-length encoding |

**Key Insight for ClawSecurity Rules:**
- These patterns survive 100% code coverage by fuzzers -- they require semantic understanding
- Our custom Semgrep rules should encode these patterns for proactive detection
- The desktop agent's real-time file watcher can flag these patterns as code is written
- Anthropic recommends shorter disclosure windows (< 90 days) due to AI discovery speed

### E. Code Remediation Engines

| Tool | Repo | Purpose |
|------|------|---------|
| **OpenRewrite** | [openrewrite/rewrite](https://github.com/openrewrite/rewrite) | Automated code refactoring + CVE fixes. Java-first, expanding |
| **Aider** | [paul-gauthier/aider](https://github.com/paul-gauthier/aider) | AI coding assistant. Best diff-application logic (study `io.py`) |

---

## 2. UI Stack (Visualizing the Fix)

### Frontend Framework
- **Next.js 16** + **React 19** + **Tailwind CSS v4** + **shadcn/ui**
- Dark-mode-first. Use [next-shadcn-dashboard-starter](https://github.com/Kiranism/next-shadcn-dashboard-starter)

### Core UI Components

| Component | Library | Purpose |
|-----------|---------|---------|
| **Diff Viewer** | [react-diff-viewer-continued](https://github.com/Aeolun/react-diff-viewer-continued) | Split-screen vulnerable vs fixed code. Red/green highlighting |
| **Charts/Gauges** | [Recharts](https://github.com/recharts/recharts) (26.6k stars) | Security Health Score gauge, OWASP coverage radar |
| **Data Viz** | [Nivo](https://github.com/plouc/nivo) (14k stars) | Animated radar charts, heatmaps, treemaps |
| **Terminal** | [Xterm.js](https://github.com/xtermjs/xterm.js) (19.9k stars) | Live agent logs in browser. GPU-accelerated |
| **Log Viewer** | [react-lazylog](https://npmjs.com/package/react-lazylog) | Streaming ANSI-colored log output, chunked loading |
| **Virtualized Lists** | [React Virtuoso](https://github.com/petyosi/react-virtuoso) | Streaming AI chat + scan results list |
| **Data Tables** | [TanStack Table](https://github.com/TanStack/table) | Vulnerability findings table with sorting/filtering |

### UI Pages

1. **Dashboard** - Security health score, active scans, recent findings, cost savings
2. **Scan Results** - Findings list with severity badges, file locations, OWASP mapping
3. **Diff Preview** - Split view: vulnerable (red) vs fixed (green). Redacted for free tier
4. **Agent Monitor** - Live xterm.js terminals showing Claude Code workers in action
5. **Billing** - Subscription management, usage tracking (X/5 fixes used), Stripe + USDC options
6. **Pricing** - Three-tier plan comparison (Free/Pro/Enterprise) with checkout CTAs
7. **Reports** - Exportable PDF/HTML security reports with executive summary

---

## 3. Architecture: The Ant Colony Model

```
                    ┌──────────────────┐
                    │   Web Dashboard  │  (Next.js + shadcn)
                    │   /scan /fix     │
                    └────────┬─────────┘
                             │ REST/WebSocket
                    ┌────────▼─────────┐
                    │   Queen API      │  (Hono + PostgreSQL)
                    │   Control Plane  │
                    └────────┬─────────┘
                             │
              ┌──────────────┼──────────────┐
              │              │              │
     ┌────────▼────┐  ┌─────▼─────┐  ┌─────▼─────┐
     │  BullMQ     │  │  Temporal  │  │  Redis     │
     │  Ingestion  │  │  Workflows │  │  Pub/Sub   │
     └────────┬────┘  └─────┬─────┘  └─────┬─────┘
              │              │              │
     ┌────────▼──────────────▼──────────────▼─────┐
     │           Worker Pool (Firecracker/E2B)      │
     │  ┌─────────┐ ┌─────────┐ ┌─────────────┐   │
     │  │Inquisitor│ │ Surgeon │ │ CC Worker   │   │
     │  │(Scanner) │ │ (Fixer) │ │ (Remote CC) │   │
     │  └─────────┘ └─────────┘ └─────────────┘   │
     └──────────────────────────────────────────────┘
              │              │              │
     ┌────────▼──────────────▼──────────────▼─────┐
     │              Payment Layer                   │
     │  ┌──────────┐          ┌──────────────────┐ │
     │  │  Stripe   │          │ USDC Subscription│ │
     │  │  Subs     │          │ (Base L2)        │ │
     │  └──────────┘          └──────────────────┘ │
     └──────────────────────────────────────────────┘
```

### 3.1 Queen API (Control Plane)

**Stack:** Hono (TypeScript) + PostgreSQL + Redis

**Endpoints:**
- `POST /api/v1/scan` - Submit repo for free security scan
- `GET /api/v1/scan/:id` - Get scan results
- `POST /api/v1/fix/preview` - Get redacted diff preview
- `GET /api/v1/fix/:id/patch` - Download patch file (requires active subscription)
- `GET /api/v1/subscription` - Get current subscription status + usage
- `POST /api/v1/subscription/checkout` - Start Stripe subscription checkout
- `POST /api/v1/subscription/cancel` - Cancel subscription at period end
- `GET /api/v1/plans` - List available subscription plans
- `WS /api/v1/stream/:scanId` - Live scan progress via WebSocket

**Database Schema:**
- `scans` - Scan requests, status, repo URL, findings count
- `findings` - Individual vulnerabilities with severity, file, line, description
- `fixes` - Generated patches, LOC count, status
- `subscriptions` - User subscription tier, status, Stripe IDs, usage tracking, period dates
- `payments` - Stripe/crypto payment records (legacy per-fix + subscription)
- `workers` - Remote CC worker registry, heartbeat, capacity

### 3.2 Agent Team (The Colony)

#### Agent 1: Inquisitor (Scanner & Triage)
- **Role:** Ingests code, runs scanner battery, deduplicates findings
- **Tools:** Semgrep, Bandit, Trivy, osv-scanner, openclaw-security-monitor, Garak
- **Output:** JSON report of vulnerabilities (High/Medium/Low)
- **Access:** Read-only to codebase
- **Model:** claude-sonnet-4-5 (fast, cost-effective for scanning)

#### Agent 2: Surgeon (Remediation)
- **Role:** Takes findings, generates minimal security patches
- **Directive:** Fix the vulnerability with cleanest code. Do not change unrelated logic
- **Tools:** File editing, git diff generation, OpenRewrite recipes
- **Output:** `.patch` file per fix
- **Model:** claude-opus-4-6 (highest quality for code generation)

#### Agent 3: Actuary (QA & Verification)
- **Role:** Verifies fix works, counts LOC for analytics
- **Process:** Apply patch in sandbox, re-run scanner, confirm fix, count meaningful LOC
- **Anti-fraud:** Reject patches that add useless comments/whitespace
- **Output:** JSON verification result with LOC count
- **Model:** claude-haiku-4-5 (fast verification)

#### Agent 4: Treasurer (Subscription & Release)
- **Role:** Subscription management, patch access gating
- **Tools:** Stripe Subscriptions API, Viem (USDC on Base L2)
- **Process:** Verify active subscription + usage limits, release full patch, increment fix usage
- **Model:** claude-haiku-4-5 (simple transactional logic)

### 3.3 Remote Claude Code Workers

**Architecture:** Temporal workflows orchestrating Claude Code instances in sandboxed environments.

**Worker Node Stack:**
- Docker container with: `claude-code`, `git`, `semgrep`, `bandit`, `trivy`, `node`
- Sandboxed via E2B (Firecracker microVMs) or Fly.io Machines
- Each worker runs in ephemeral microVM (~150ms boot, <5MiB overhead)
- Network: strict egress controls (package registries only)

**Orchestration:**
- **Temporal** for durable workflow execution (scan -> fix -> verify -> count LOC -> deliver)
- **BullMQ** as lightweight ingestion queue before Temporal handoff
- Auto-retry on worker crash (Temporal handles this natively)
- Worker pool scales based on queue depth

**Worker Lifecycle:**
1. Worker polls Temporal task queue
2. Receives scan/fix job with repo URL + findings
3. Clones repo into sandboxed filesystem
4. Runs Claude Code with specific security instructions
5. Streams logs via Redis pub/sub to WebSocket
6. Reports results back to Temporal workflow
7. MicroVM destroyed after completion

### 3.4 Payment Layer

**Subscription Tiers:**

| Tier | Price | Fixes/Month | Priority Queue | API Access |
|------|-------|-------------|----------------|------------|
| **Free** | $0 | 0 (scans only) | No | No |
| **Pro** | $19/mo | 5 | Yes | No |
| **Enterprise** | $99/mo | Unlimited | Yes | Yes |

**Fiat (Stripe):**
- Stripe Subscriptions API for recurring billing
- `POST /subscription/checkout` creates Stripe Checkout session (mode: "subscription")
- Webhook handling for `customer.subscription.created/updated/deleted` and `invoice.payment_succeeded/failed`
- Subscription management: cancel at period end, reactivate, change tier
- npm: `stripe` (TypeScript SDK)

**Crypto (USDC on Base L2):**
- `ClawSubscription.sol` smart contract for on-chain subscription payments
- Users call `subscribe(userId, amount, months)` with USDC approval
- Contract tracks subscription periods and amounts
- TypeScript: Viem (backend verification), Wagmi (frontend wallet connection)
- Low gas fees on Base L2

**Usage Tracking:**
- `fixesUsedThisMonth` counter in subscriptions table
- Incremented on each patch download via `incrementFixUsage()`
- Monthly reset via `resetMonthlyUsage()` at period boundary
- Pro tier gated at 5 fixes/month; Enterprise unlimited

---

## 4. OpenClaw Integration

ClawSecurity integrates with OpenClaw at three levels:

### 4.1 As an OpenClaw Plugin
- Extend `src/security/skill-scanner.ts` with advanced scanning rules
- Register gateway RPC methods for security operations
- Register agent tools for security workflows
- Config validation for security policy enforcement
- Plugin manifest: `openclaw.plugin.json`

### 4.2 As a Standalone Platform
- Web dashboard for scan results and fix management
- API for programmatic scanning (CI/CD integration)
- Claude Code worker fleet for automated fixes

### 4.3 As a Claude Code Skill
- `/scan` - Run security scan on current project
- `/fix` - Generate and apply security fix
- `/security-report` - Generate comprehensive security report

---

## 5. Desktop Agent (ClawSec Guard)

### 5.1 Overview

A lightweight local security daemon for macOS and Linux that continuously monitors AI agent activity, scans code changes in real-time, and syncs findings to the ClawSecurity cloud platform. Think CrowdStrike for AI agents.

```
┌─────────────────────────────────────────────────────────────┐
│  ClawSec Guard (Tauri -- Rust + WebView)                    │
│                                                             │
│  ┌────────────┐  ┌─────────────┐  ┌───────────────┐        │
│  │ File       │  │ Process     │  │ Network       │        │
│  │ Watcher    │  │ Monitor     │  │ Inspector     │        │
│  │ (notify)   │  │ (/proc,     │  │ (eBPF/        │        │
│  │            │  │  sysctl)    │  │  NW Extension)│        │
│  └─────┬──────┘  └──────┬──────┘  └───────┬───────┘        │
│        └────────────────┼─────────────────┘                │
│                  ┌──────▼──────┐                            │
│                  │ Scan Engine │  (bundled Semgrep rules    │
│                  │ + Anthropic │   + Anthropic zero-day     │
│                  │ Zero-Day DB │   patterns)                │
│                  └──────┬──────┘                            │
│                  ┌──────▼──────┐                            │
│                  │ Alert Hub   │  (SQLite offline-first,    │
│                  │ + Local DB  │   delta sync to cloud)     │
│                  └──────┬──────┘                            │
│                  ┌──────▼──────┐                            │
│                  │ Menubar App │  (system tray icon,        │
│                  │ + Dashboard │   WebView mini-dashboard)  │
│                  └─────────────┘                            │
└──────────────────────┬──────────────────────────────────────┘
                       │ Sync (WebSocket + REST)
                       │ Same JWT auth / API keys
                       │ Same @clawsec/shared types
                       ▼
              ClawSec Cloud API (existing)
```

### 5.2 Platform Support

| Platform | Priority | Technology | Distribution |
|----------|----------|------------|-------------|
| **macOS** | P0 | Tauri 2 (Rust + WebView2) | Homebrew + DMG |
| **Linux** | P0 | Tauri 2 (Rust + WebView2) | apt/rpm/snap/Homebrew |
| **Windows** | P1 | Tauri 2 (same codebase) | winget + MSI |
| **iOS** | P2 | Swift (dashboard + alerts only) | App Store |
| **Android** | P3 | Kotlin (dashboard + alerts only) | Play Store |

### 5.3 Core Modules

#### Module 1: File Watcher (Rust -- `notify` crate)
- Watch project directories via inotify (Linux) / kqueue (macOS) / ReadDirectoryChanges (Windows)
- Auto-scan modified files against bundled Semgrep rules + Anthropic zero-day patterns
- Pre-commit hook integration: block commits with critical findings
- Secret detection: flag `.env` files, hardcoded API keys, tokens
- Configurable watch paths and ignore patterns (`.clawsecignore`)

#### Module 2: Agent Process Monitor (Rust)
- Track child processes spawned by OpenClaw agents
- Flag dangerous operations: `rm -rf`, `curl | bash`, `chmod 777`, privilege escalation
- Sandbox scoring: rate agent behavior as safe / suspicious / malicious
- Kill switch: terminate runaway agents exceeding CPU/memory/network thresholds
- Audit log: record all agent-initiated system calls with timestamps

#### Module 3: Network Inspector (Rust)
- Monitor outbound connections from agent processes
- Flag data exfiltration (large uploads to unknown hosts)
- Detect C2 patterns (periodic beaconing, DNS tunneling)
- Domain reputation checking against threat intelligence feeds
- TLS certificate pinning validation for known-good endpoints

#### Module 4: Skill/Plugin Scanner (Rust + TypeScript)
- Scan installed OpenClaw skills before execution
- Static analysis for backdoors, obfuscated code, `eval()`, dynamic imports
- Dependency audit: check npm/pip deps against OSV + GitHub Advisory DB
- Trust scoring: verified publisher vs unknown
- Quarantine untrusted skills until manual approval

#### Module 5: Rule Update Engine
- Pull latest Semgrep rules from ClawSec cloud API
- Delta updates: only download new/modified rules
- Anthropic zero-day pattern feed: new patterns as Anthropic discloses
- Offline fallback: bundled baseline ruleset works without connectivity
- Version pinning: lock to specific rule version per project

### 5.4 Integration with Cloud Platform

| Cloud Component | Desktop Reuse |
|----------------|---------------|
| `@clawsec/shared` | Same TypeScript types for findings, scans, fixes |
| `@clawsec/scanner` | Same 12+ custom Semgrep rules, same engine orchestration |
| `@clawsec/fixer` | Same patch generation -- fix locally, not just in cloud |
| `@clawsec/payment` | Same Stripe subscriptions + USDC for plan upgrades |
| `docs/openapi.yaml` | Desktop agent is another API client |
| OTEL tracing | Desktop spans flow into same collector |
| JWT / API keys | Same auth system, same user account |

**Unified Finding Feed:**
Desktop findings sync to the same `findings` table with `source` field:
- `source: "cloud"` -- CI/cloud scan
- `source: "desktop-watcher"` -- real-time file change detection
- `source: "desktop-process"` -- agent behavior alert
- `source: "desktop-network"` -- network anomaly

The existing dashboard, OWASP radar chart, severity filters all work unchanged.

### 5.5 Local Storage (SQLite)

Offline-first architecture using SQLite for local finding cache:

```sql
-- Mirrors cloud schema, adds sync metadata
CREATE TABLE local_findings (
  id TEXT PRIMARY KEY,
  scan_id TEXT,
  source TEXT NOT NULL,           -- 'watcher', 'process', 'network', 'skill'
  engine TEXT NOT NULL,
  rule_id TEXT NOT NULL,
  severity TEXT NOT NULL,
  file_path TEXT NOT NULL,
  line_number INTEGER,
  title TEXT NOT NULL,
  description TEXT,
  synced_at TIMESTAMP,            -- NULL = not yet synced
  dismissed BOOLEAN DEFAULT FALSE
);

CREATE TABLE agent_activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  agent_name TEXT,
  pid INTEGER,
  action TEXT NOT NULL,            -- 'spawn', 'file_write', 'network', 'exec'
  target TEXT,                     -- file path, URL, command
  risk_score REAL,                 -- 0.0 - 1.0
  blocked BOOLEAN DEFAULT FALSE
);

CREATE TABLE rule_versions (
  rule_id TEXT PRIMARY KEY,
  version TEXT NOT NULL,
  content TEXT NOT NULL,
  updated_at TIMESTAMP
);
```

### 5.6 Monetization

| Tier | Price | Features |
|------|-------|----------|
| **Free** | $0 | Unlimited scans, file watcher, local-only findings, no fixes |
| **Pro** | $19/mo | 5 fixes/month, priority queue, cloud sync, real-time monitoring |
| **Enterprise** | $99/mo | Unlimited fixes, API access, team/org support, dedicated support |

### 5.7 Desktop Project Structure

```
apps/desktop/
├── src-tauri/                    # Rust backend
│   ├── src/
│   │   ├── main.rs               # Tauri entry point
│   │   ├── watcher.rs            # File system watcher (notify crate)
│   │   ├── process_monitor.rs    # Agent process tracker
│   │   ├── network_inspector.rs  # Outbound connection monitor
│   │   ├── scanner.rs            # Local scan engine (shells out to semgrep)
│   │   ├── skill_scanner.rs      # OpenClaw skill auditor
│   │   ├── db.rs                 # SQLite operations (rusqlite)
│   │   ├── sync.rs               # Cloud sync engine (delta upload)
│   │   ├── rules.rs              # Rule update manager
│   │   ├── tray.rs               # System tray icon + menu
│   │   └── commands.rs           # Tauri IPC commands
│   ├── Cargo.toml
│   └── tauri.conf.json
├── src/                          # TypeScript frontend (WebView)
│   ├── App.tsx                   # Main dashboard
│   ├── pages/
│   │   ├── Dashboard.tsx         # Security score + live activity
│   │   ├── Findings.tsx          # Local findings list
│   │   ├── Activity.tsx          # Agent activity audit log
│   │   ├── Settings.tsx          # Watch paths, thresholds, cloud sync
│   │   └── Rules.tsx             # Installed rules + update status
│   ├── components/               # Reuses shadcn/ui from apps/web
│   └── lib/
│       ├── api.ts                # Tauri IPC bridge
│       └── store.ts              # Local state (zustand)
├── package.json
└── vite.config.ts
```

### 5.8 Anthropic Zero-Day Rule Integration

The desktop agent ships with detection rules derived from Anthropic's disclosed zero-day patterns:

```yaml
# rules/anthropic-zero-days.yml
rules:
  - id: clawsec-azd-001-incomplete-bounds-fix
    pattern: |
      strncpy($BUF, $SRC, $LEN);
      ...
      // Missing: bounds check on sibling function
    message: "Potential incomplete bounds fix -- check sibling implementations"
    severity: HIGH
    metadata:
      source: "Anthropic Red Team 2026"
      reference: "GhostScript Type 1 charstring bounds bypass"

  - id: clawsec-azd-002-unsafe-strcat-chain
    patterns:
      - pattern: |
          strcat($BUF, $A);
          ...
          strcat($BUF, $B);
      - pattern-not: |
          if (strlen($BUF) + strlen($A) < sizeof($BUF))
    message: "Successive strcat without length validation -- buffer overflow risk"
    severity: CRITICAL
    metadata:
      source: "Anthropic Red Team 2026"
      reference: "OpenSC buffer overflow via strcat chain"

  - id: clawsec-azd-003-compression-size-assumption
    pattern: |
      $BUF = malloc($INPUT_SIZE);
      ...
      $COMPRESS_FUNC(..., $BUF, ...);
    message: "Buffer sized to input length for compression output -- LZW/deflate can expand"
    severity: HIGH
    metadata:
      source: "Anthropic Red Team 2026"
      reference: "CGIF LZW compression buffer overflow"
```

---

## 6. Tech Stack Summary

| Layer | Technology | Why |
|-------|-----------|-----|
| **Frontend** | Next.js 16 + shadcn/ui + Tailwind CSS v4 | Dark-mode dashboard, component library |
| **API** | Hono (TypeScript) | Lightweight, fast, TypeScript-native |
| **Database** | PostgreSQL | Scans, findings, payments, worker state |
| **Cache/Queue** | Redis + BullMQ | Job ingestion, pub/sub for live streaming |
| **Orchestration** | Temporal (TypeScript SDK) | Durable workflows for scan/fix pipelines |
| **Sandboxing** | E2B / Firecracker microVMs | Isolated code execution per scan |
| **Payment (fiat)** | Stripe Subscriptions API | Recurring billing with TypeScript SDK |
| **Payment (crypto)** | Foundry + Viem + USDC on Base | ClawSubscription contract for on-chain subs |
| **Diff viewer** | react-diff-viewer-continued | Split before/after view |
| **Terminal** | Xterm.js | Live worker logs in browser |
| **Charts** | Recharts + Nivo | Security score gauges, radar charts |
| **Testing** | Vitest | Unit/integration/e2e tests |
| **Linting** | Oxlint + Oxfmt | Fast Rust-based linting |
| **CI/CD** | GitHub Actions | Build, test, deploy pipeline |

---

## 6. Project Structure

```
clawsecurity/
├── apps/
│   └── web/                    # Next.js dashboard
│       ├── app/                # App router pages
│       │   ├── dashboard/      # Main dashboard
│       │   ├── scan/           # Scan results
│       │   ├── fix/            # Diff preview + payment
│       │   ├── monitor/        # Live agent terminals
│       │   └── billing/        # Payment history
│       ├── components/         # Reusable UI components
│       │   ├── diff-viewer/    # Code diff component
│       │   ├── terminal/       # Xterm.js wrapper
│       │   ├── charts/         # Security score charts
│       │   └── findings/       # Vulnerability cards
│       └── lib/                # Client utilities
├── packages/
│   ├── api/                    # Hono API server
│   │   ├── routes/             # API routes
│   │   ├── services/           # Business logic
│   │   ├── db/                 # PostgreSQL schema + queries
│   │   └── queue/              # BullMQ job definitions
│   ├── scanner/                # Security scanner orchestrator
│   │   ├── engines/            # Semgrep, Bandit, Trivy wrappers
│   │   ├── rules/              # Custom OpenClaw scan rules
│   │   └── report/             # Finding deduplication + formatting
│   ├── fixer/                  # Remediation engine
│   │   ├── patch/              # Patch generation + validation
│   │   ├── verify/             # Re-scan after fix
│   │   └── pricing/            # LOC counter (analytics)
│   ├── payment/                # Payment processing
│   │   ├── stripe/             # Stripe Subscriptions + webhooks
│   │   └── crypto/             # USDC subscription on Base L2
│   ├── worker/                 # Remote CC worker runtime
│   │   ├── temporal/           # Temporal workflow definitions
│   │   ├── sandbox/            # E2B/Firecracker integration
│   │   └── agent/              # Claude Code wrapper
│   └── shared/                 # Shared types, utilities
├── contracts/                  # Solidity contracts (escrow + subscription)
│   ├── src/                    # Contract source (ClawEscrow.sol, ClawSubscription.sol)
│   ├── test/                   # Foundry tests
│   └── script/                 # Deployment scripts
├── openclaw/                   # OpenClaw submodule (reference)
├── .claude/                    # Claude Code config
│   ├── settings.json           # Agent teams enabled
│   └── skills/                 # Claude Code skills
├── .agents/                    # Agent team definitions
│   └── skills/                 # PR workflow skills
├── infra/                      # Deployment configs
│   ├── docker/                 # Dockerfiles
│   ├── railway/                # Railway config
│   └── terraform/              # Cloud infrastructure
└── docs/                       # Documentation
```

---

## 7. Agent Team Launch Plan

### Phase 1: Foundation (Week 1-2)
1. Initialize monorepo with pnpm workspaces
2. Set up PostgreSQL schema (scans, findings, fixes, payments)
3. Build Hono API with `/scan` and `/results` endpoints
4. Integrate Semgrep + openclaw-security-monitor as first scanners
5. Basic CLI: `clawsec scan <repo>`

### Phase 2: Dashboard (Week 3-4)
1. Next.js app with shadcn/ui dark theme
2. Dashboard page with security health score
3. Scan results page with findings table
4. Diff viewer component for fix previews
5. WebSocket streaming for live scan progress

### Phase 3: Remediation Engine (Week 5-6)
1. Claude Code integration for patch generation
2. Patch verification pipeline (re-scan after fix)
3. LOC counter with anti-fraud checks
4. Preview endpoint with redacted diffs

### Phase 4: Payment (Week 7-8)
1. Stripe Subscriptions for recurring billing (Free/Pro/Enterprise)
2. Subscription checkout + management flows
3. ClawSubscription.sol contract for USDC on Base L2
4. Viem/Wagmi integration for crypto subscription payments

### Phase 5: Worker Fleet (Week 9-10)
1. Temporal workflow definitions
2. Docker worker image with scanner toolchain
3. E2B sandbox integration
4. Worker pool scaling and monitoring
5. Live terminal streaming via xterm.js

### Phase 6: Polish & Launch (Week 11-12)
1. Security report generation (PDF/HTML)
2. OpenClaw plugin integration
3. CI/CD pipeline
4. Documentation
5. Public beta launch
