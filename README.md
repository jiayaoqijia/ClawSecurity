# ClawSecurity

Advanced AI-powered security scanning and remediation platform for code, containers, and dependencies.

> **Need a professional, in-depth security audit for your protocol?** Contact us at **maintainers@altresear.ch** — we offer comprehensive manual + AI-assisted security reviews tailored to your codebase.

## Features

- **Multi-Engine Scanning** — Semgrep, Trivy, and osv-scanner run in parallel inside sandboxed microVMs
- **12 Custom Security Rules** — Purpose-built detectors targeting common vulnerability patterns
- **AI-Powered Remediation** — Automated patch generation with verification and LOC-based pricing
- **Ant Colony Architecture** — Central Queen API coordinates a swarm of worker agents (Inquisitor, Surgeon, Actuary, Treasurer)
- **OWASP Top 10 Coverage** — Full coverage with severity scoring and classification
- **Sandboxed Execution** — Every scan runs in an isolated E2B / Firecracker microVM
- **Flexible Billing** — Free scans, subscription-based fixes (Pro and Enterprise tiers coming soon) via Stripe or USDC on Base L2
- **3 Application Surfaces** — Web (Next.js 16), CLI (Commander.js), Desktop (Tauri 2)
- **Real-Time Monitoring** — WebSocket streaming, Xterm.js live terminal, Prometheus metrics, OpenTelemetry tracing
- **OpenClaw Integration** — Plugin manifest + installable skill for the OpenClaw agent platform
- **1,749 Tests** — Vitest + Playwright E2E, CI/CD gated

## Quick Start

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

### Web Dashboard

```bash
pnpm dev        # API server (port 3001)
pnpm dev:web    # Frontend (port 3000)
# Open http://localhost:3000
```

### Docker

```bash
docker compose up    # Full stack: API + Web + PostgreSQL + Redis + Worker
```

### Desktop (Tauri)

```bash
cd apps/desktop && pnpm tauri dev
```

## How It Works

1. **Scan (Free)** — Submit a repo URL or local path for a comprehensive security assessment
2. **Review** — Prioritized findings with OWASP classification, severity, and file:line locations
3. **Subscribe** — Choose Free (scans only), or upgrade to Pro / Enterprise when available
4. **Fix** — Download the verified patch or let a worker agent apply it automatically

## Architecture

```
Web Dashboard (Next.js)  -->  Queen API (Hono)  -->  Worker Pool (Agents)
                                    |
                              BullMQ + Temporal
                                    |
                         Firecracker microVM Sandbox

Desktop Agent (Tauri)  ──sync──>  Queen API (same)
```

**The Colony:**

| Agent | Role |
|-------|------|
| **Inquisitor** | Scans code with security engines, deduplicates findings |
| **Surgeon** | Generates minimal security patches |
| **Actuary** | Verifies fixes, counts LOC |
| **Treasurer** | Manages subscriptions (Stripe/USDC), gates patch access |

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 16, shadcn/ui, Tailwind CSS v4, Recharts, Nivo, Xterm.js |
| Desktop | Tauri 2 (Rust + WebView), notify, rusqlite, tokio |
| API | Hono (TypeScript), Zod validation |
| Database | PostgreSQL (Drizzle ORM) + SQLite (desktop) |
| Queue | BullMQ (ingestion) + Temporal (orchestration) |
| Sandbox | E2B / Firecracker microVMs |
| Payment | Stripe Subscriptions + USDC on Base L2 (Foundry + Viem) |
| Auth | JWT + API keys + GitHub OAuth + Google OAuth |
| Observability | Pino + Prometheus + OpenTelemetry |
| Testing | Vitest (1,749 tests) + Playwright E2E |
| CI/CD | GitHub Actions → Railway |

## Project Structure

```
clawsecurity/
├── apps/
│   ├── web/               # Next.js dashboard (11 pages, 14+ components)
│   └── desktop/           # Tauri 2 desktop agent (ClawSec Guard)
├── packages/
│   ├── api/               # Hono API server (30+ endpoints, auth, observability)
│   ├── scanner/           # Scanner orchestrator (3 engines + 12 custom rules)
│   ├── fixer/             # Remediation engine (patch, verify, LOC count)
│   ├── payment/           # Stripe subscriptions + USDC escrow (Base L2)
│   ├── worker/            # Temporal workflows + E2B sandbox + log streaming
│   ├── cli/               # clawsec CLI (scan, fix, report, schedule, settings)
│   └── shared/            # DB schema, types, utilities
├── contracts/             # ClawEscrow.sol + ClawSubscription.sol (Foundry)
├── skills/                # OpenClaw skill (SKILL.md)
├── docs/                  # OpenAPI 3.1 spec
├── infra/                 # Dockerfiles, deployment configs
└── .github/workflows/     # CI + unified release pipeline
```

## Test Coverage

| Package | Tests |
|---------|-------|
| `@clawsec/shared` | 118 |
| `@clawsec/scanner` | 110 |
| `@clawsec/fixer` | 78 |
| `@clawsec/payment` | 91 |
| `@clawsec/api` | 741 |
| `@clawsec/worker` | 133 |
| `@clawsec/cli` | 63 |
| `apps/web` | 263 |
| `apps/desktop` | 152 |
| **Total** | **1,749** |

## Live Deployment

| Service | URL |
|---------|-----|
| API | https://api.clawsecurity.io |
| Frontend | https://clawsecurity.io |

Hosted on [Railway](https://railway.app) with PostgreSQL and Redis.

## Development

```bash
pnpm install
pnpm dev        # API server (port 3001)
pnpm dev:web    # Frontend (port 3000)
pnpm test       # Run all 1,749 tests
pnpm check      # Type-check all packages
```

Requires Node 22+ and pnpm 10+.

## Contributing

1. Fork the repository
2. Add security rules or improve detection accuracy
3. Submit findings from real audits (anonymized)
4. Reduce false positives and improve remediation quality

## Disclaimer

**THIS SOFTWARE IS PROVIDED "AS IS" WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS OR IMPLIED.**

ClawSecurity is an automated security scanning tool and is **not a substitute for a comprehensive, professional manual security audit**. While ClawSecurity employs multiple security engines (Semgrep, Trivy, osv-scanner) and custom detection rules, **no automated tool can guarantee the detection of all vulnerabilities, bugs, or security issues**. New attack vectors, zero-day exploits, and novel vulnerability patterns may not be covered.

**Use at your own risk.** You are solely responsible for any decisions you make based on ClawSecurity's output, including deploying code, managing infrastructure, or modifying applications. The absence of findings does not certify a codebase as secure.

**Limitation of liability:** To the maximum extent permitted by applicable law, Alt Research Ltd., its directors, officers, employees, agents, and affiliates shall not be liable for any indirect, incidental, special, consequential, or punitive damages, including but not limited to loss of funds, data, profits, revenue, or business opportunities arising from the use of this software or reliance on its output.

**Indemnification:** By using ClawSecurity, you agree to indemnify, defend, and hold harmless Alt Research Ltd. from any claims, liabilities, damages, losses, costs, and expenses arising from your use of the software or any reliance on the software's output.

For a professional manual audit, contact **maintainers@altresear.ch**.

## Donate

If you find ClawSecurity useful, consider donating:

**EVM (Ethereum / Base / Arbitrum / etc.):** `0x03978ef315341ed6501c9a571e36695905a0b931`

## License

Copyright Alt Research Ltd. 2026. All rights reserved. See [LICENSE](LICENSE) for details.
