# ClawSecurity: The "Ant Colony" Architecture

> Free security scanning for OpenClaw agents/users. Paid remediation at $0.01/LOC via Stripe and crypto (ETH/Base).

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
3. **Diff Preview** - Split view: vulnerable (red) vs fixed (green). Blurred until paid
4. **Agent Monitor** - Live xterm.js terminals showing Claude Code workers in action
5. **Billing** - Usage history, LOC charges, Stripe + crypto payment options
6. **Reports** - Exportable PDF/HTML security reports with executive summary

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
     │  │  Stripe   │          │ USDC Escrow      │ │
     │  │  Meters   │          │ (Base L2)        │ │
     │  └──────────┘          └──────────────────┘ │
     └──────────────────────────────────────────────┘
```

### 3.1 Queen API (Control Plane)

**Stack:** Hono (TypeScript) + PostgreSQL + Redis

**Endpoints:**
- `POST /api/v1/scan` - Submit repo for free security scan
- `GET /api/v1/scan/:id` - Get scan results
- `POST /api/v1/fix/preview` - Get redacted diff preview + price quote
- `POST /api/v1/fix/purchase` - Pay and unlock full patch
- `GET /api/v1/fix/:id/patch` - Download patch file (post-payment)
- `WS /api/v1/stream/:scanId` - Live scan progress via WebSocket

**Database Schema:**
- `scans` - Scan requests, status, repo URL, findings count
- `findings` - Individual vulnerabilities with severity, file, line, description
- `fixes` - Generated patches, LOC count, price, payment status
- `payments` - Stripe/crypto payment records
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

#### Agent 3: Actuary (QA & Pricing)
- **Role:** Verifies fix works, calculates LOC-based price
- **Process:** Apply patch in sandbox, re-run scanner, confirm fix, count LOC
- **Anti-fraud:** Reject patches that add useless comments/whitespace to inflate price
- **Output:** JSON "Quote" object with price breakdown
- **Model:** claude-haiku-4-5 (fast verification)

#### Agent 4: Treasurer (Payment & Release)
- **Role:** Payment processing, patch delivery
- **Tools:** Stripe API, Viem (Base/ETH)
- **Process:** Present redacted preview, process payment, release full patch
- **Model:** claude-haiku-4-5 (simple transactional logic)

### 3.3 Remote Claude Code Workers

**Architecture:** Temporal workflows orchestrating Claude Code instances in sandboxed environments.

**Worker Node Stack:**
- Docker container with: `claude-code`, `git`, `semgrep`, `bandit`, `trivy`, `node`
- Sandboxed via E2B (Firecracker microVMs) or Fly.io Machines
- Each worker runs in ephemeral microVM (~150ms boot, <5MiB overhead)
- Network: strict egress controls (package registries only)

**Orchestration:**
- **Temporal** for durable workflow execution (scan -> fix -> verify -> price -> deliver)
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

**Fiat (Stripe):**
- Stripe Meters API for pay-per-LOC billing
- `lines_of_code_fixed` meter with sum aggregation
- Graduated pricing: first 100 LOC at $0.01, bulk discounts possible
- Stripe Checkout for one-time fix purchases
- npm: `stripe` (TypeScript SDK)

**Crypto (Base/ETH):**
- Custom USDC escrow smart contract on Base L2
- Built with Foundry (Solidity testing + deployment)
- Flow: User deposits USDC -> Fix verified -> User signs release -> Escrow pays ClawSecurity
- TypeScript: Viem (backend), Wagmi (frontend wallet connection)
- Low gas fees on Base L2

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

## 5. Tech Stack Summary

| Layer | Technology | Why |
|-------|-----------|-----|
| **Frontend** | Next.js 16 + shadcn/ui + Tailwind CSS v4 | Dark-mode dashboard, component library |
| **API** | Hono (TypeScript) | Lightweight, fast, TypeScript-native |
| **Database** | PostgreSQL | Scans, findings, payments, worker state |
| **Cache/Queue** | Redis + BullMQ | Job ingestion, pub/sub for live streaming |
| **Orchestration** | Temporal (TypeScript SDK) | Durable workflows for scan/fix pipelines |
| **Sandboxing** | E2B / Firecracker microVMs | Isolated code execution per scan |
| **Payment (fiat)** | Stripe Meters API | Pay-per-LOC with TypeScript SDK |
| **Payment (crypto)** | Foundry + Viem + USDC on Base | Low-fee escrow contract |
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
│   │   └── pricing/            # LOC counter + anti-fraud
│   ├── payment/                # Payment processing
│   │   ├── stripe/             # Stripe Meters integration
│   │   └── crypto/             # Base/ETH escrow
│   ├── worker/                 # Remote CC worker runtime
│   │   ├── temporal/           # Temporal workflow definitions
│   │   ├── sandbox/            # E2B/Firecracker integration
│   │   └── agent/              # Claude Code wrapper
│   └── shared/                 # Shared types, utilities
├── contracts/                  # Solidity escrow contracts
│   ├── src/                    # Contract source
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
1. Stripe Meters integration for LOC billing
2. Checkout flow for fix purchases
3. Solidity escrow contract for Base L2
4. Viem/Wagmi integration for crypto payments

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
