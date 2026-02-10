# ClawSecurity

> Free security scanning for OpenClaw agents and users. Subscription-based remediation (Free / Pro $19/mo / Enterprise $99/mo).

ClawSecurity is a security scanning and remediation platform built for the [OpenClaw](https://github.com/openclaw/openclaw) ecosystem. It uses an "Ant Colony" architecture -- a central Queen API coordinates a swarm of remote Claude Code worker agents that perform scanning and fixing.

## How It Works

1. **Scan (Free)** -- Submit a repo and get a comprehensive security assessment using Semgrep, Trivy, and osv-scanner
2. **Preview** -- See a redacted diff showing what will be fixed
3. **Subscribe** -- Choose a plan: Free (scans only), Pro ($19/mo, 5 fixes/month), or Enterprise ($99/mo, unlimited). Pay via Stripe or USDC on Base L2
4. **Fix** -- Download and apply the patch, or let a Claude Code worker apply it automatically

## Architecture

```
Web Dashboard (Next.js)  -->  Queen API (Hono)  -->  Worker Pool (Claude Code)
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

## Current Status

**Phases 1-15 complete.** All packages built, tested, and integrated end-to-end.

| Package | Purpose | Tests |
|---------|---------|-------|
| `@clawsec/shared` | DB schema (Drizzle), types, migrations, seed data, desktop types | 118 |
| `@clawsec/scanner` | Semgrep, Trivy, osv-scanner + 12 custom rules + Anthropic zero-day rules + rule registry | 110 |
| `@clawsec/fixer` | Patch generation, verification, LOC counting, redactor | 78 |
| `@clawsec/payment` | Stripe subscriptions + USDC on Base L2 | 91 |
| `@clawsec/api` | Hono REST API + auth + subscriptions + OTEL tracing + OpenClaw plugin + sync API | 741 |
| `@clawsec/worker` | Temporal workflows + E2B sandbox + error recovery + circuit breaker | 133 |
| `@clawsec/cli` | `clawsec scan/fix/report/schedule/integration/settings` | 63 |
| `apps/web` | Next.js dashboard -- pricing, billing, subscriptions, Web Vitals, E2E | 263 |
| `apps/desktop` | Tauri 2 desktop agent -- Rust backend + React frontend | 152 |
| **Total** | | **1,749** |

**Dashboard** (`apps/web`): Next.js 16 + shadcn/ui, dark-mode-first. Pages: Dashboard, Scans, Scan Detail, Fixes, Fix Preview (react-diff-viewer), Monitor (Xterm.js), Billing, Integrations (GitHub repos), Schedules (cron scans), Settings (notifications). API client with WebSocket streaming, OWASP radar chart, loading skeletons, error boundaries.

**Desktop Agent** (`apps/desktop`): Tauri 2 (Rust + WebView) desktop security daemon. Rust backend with 11 modules: file watcher (notify crate), agent process monitor, network inspector, local Semgrep scanner, OpenClaw skill auditor, SQLite database, cloud sync engine, rule update manager, system tray, and IPC commands. React frontend with Dashboard (security score gauge), Findings, Activity audit log, Settings, and Rules pages. Zustand state management. Offline-first with delta sync to cloud.

**Anthropic Zero-Day Rules** (`packages/scanner`): Detection rules derived from Anthropic Red Team 2026 disclosures -- GhostScript bounds bypass, OpenSC buffer overflow, CGIF LZW compression overflow. Rule registry with YAML loading, cloud merge, and filtering by source/category/severity. REST API for rule management.

**Cloud Sync** (`packages/api` + `packages/shared`): Desktop-to-cloud sync endpoints for findings and agent activity. Finding deduplication by fingerprint. Source field on findings (`cloud`, `desktop-watcher`, `desktop-process`, `desktop-network`, `desktop-skill`). Agent activity log and rule version tables.

**Payment** (`apps/web`): Three-tier subscription model (Free/Pro/Enterprise) with Stripe recurring subscriptions and USDC crypto option on Base L2. Pricing page, subscription management (change tier, cancel, reactivate), billing dashboard with usage tracking and payment history.

**Worker Pool** (`packages/worker` + `packages/api`): Worker self-registration with heartbeat and stale detection. E2B sandbox integration with local fallback for isolated execution. Redis pub/sub live log streaming to WebSocket/xterm.js terminal. Pool capacity tracking and queue depth monitoring.

**End-to-End Pipeline:** API → BullMQ → Temporal bridge → scan/fix workflows → results.

**Smart Contracts** (`contracts/`): ClawEscrow.sol + ClawSubscription.sol with Foundry tests.

**Auth & Security** (`packages/api`): JWT + API key authentication, user registration/login, GitHub OAuth (authorize + callback). Security headers (CSP, HSTS, X-Frame-Options), CORS hardening, rate limiting, audit logging. Zod request validation on schedules, notifications, and GitHub routes.

**Shared Types** (`packages/shared`): Exported Schedule, GithubIntegration, NotificationPreferences, PaginatedResponse, ErrorResponse, desktop agent types (FindingSource, AgentActivityEntry, SyncPayload, DesktopSettings, SecurityScore). Used across API, CLI, desktop, and frontend packages.

**API Documentation** (`docs/`): OpenAPI 3.1 spec covering all 30+ endpoints including GitHub webhooks, schedules CRUD, notifications, scan export, sync, rules, and OAuth.

**GitHub Integration** (`packages/api`): Webhook receiver with HMAC-SHA256 signature verification, auto-scan on push/PR. GitHub OAuth login. Repo management (register, list, delete integrations).

**Scheduled Scans** (`packages/api` + `packages/worker`): Cron-based recurring scan schedules with Temporal workflow orchestration. CRUD schedule management with next-run computation.

**Notifications** (`packages/api`): Email notifications for scan completion and high-severity alerts. Notification preference management (email toggles, Slack webhook URL).

**Report Export** (`packages/api`): Scan report generation in JSON, Markdown, and HTML formats. Dark-mode styled HTML reports with OWASP mapping.

**Observability** (`packages/api`): Pino structured logging (JSON in prod, pretty in dev), Prometheus metrics at GET /metrics (request counters, duration histograms, job/pool gauges), request-id middleware. OpenTelemetry distributed tracing with OTLP exporter. Graceful shutdown with SIGTERM/SIGINT handling and `/healthz` readiness probe. Web Vitals tracking (LCP, FID, CLS, TTFB, INP) in the frontend.

**Database Migrations** (`packages/shared`): Drizzle ORM migration infrastructure with config and CLI runner.

**OpenClaw Plugin** (`openclaw.plugin.json` + `packages/api/src/plugin.ts`): Plugin manifest with `register(api)` integration exposing scan, fix, report, sensitive-data-detection, and agent-monitoring capabilities to the OpenClaw agent platform.

**OpenClaw Skill** (`skills/clawsecurity/SKILL.md`): Installable skill for OpenClaw agents with `/clawsec-scan`, `/clawsec-fix`, `/clawsec-report`, and `/clawsec-monitor` commands. API-key gated, cross-platform, installable via ClawHub or manual copy.

**Database Seeding** (`packages/shared/src/db/seed.ts`): Idempotent seed script with 2 users, 3 scans, 8 findings (all OWASP categories), 2 fixes, 2 GitHub integrations, 2 schedules, 2 notification preferences.

**Deployment Configs** (`infra/`): Railway (`railway.toml`), Fly.io (`fly.toml`), and environment variable documentation. Grafana dashboard with 6 panels for Prometheus metrics visualization.

**Infrastructure:** Dockerfiles (API + Web + Worker), Docker Compose (5 services), GitHub Actions CI. Railway deployment with PostgreSQL + Redis.

## Live Deployment

| Service | URL |
|---------|-----|
| API | https://api.clawsecurity.io |
| Frontend | https://clawsecurity.io |

Hosted on [Railway](https://railway.app) with PostgreSQL and Redis.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 16, shadcn/ui, Tailwind CSS v4, Recharts, Nivo, Xterm.js |
| Desktop | Tauri 2 (Rust + WebView), notify, rusqlite, tokio, zustand |
| API | Hono (TypeScript) |
| Database | PostgreSQL (Drizzle ORM) + SQLite (desktop) |
| Queue | BullMQ + Temporal |
| Sandbox | E2B / Firecracker microVMs |
| Payment (fiat) | Stripe Subscriptions |
| Payment (crypto) | USDC on Base L2 (Foundry + Viem) |
| Auth | JWT (jose) + API keys + bcryptjs |
| Observability | Pino logging + Prometheus (prom-client) + OpenTelemetry |
| Testing | Vitest (1,749 tests) + Playwright E2E |
| CLI | Commander.js (`clawsec` binary) |
| CI/CD | GitHub Actions |
| Hosting | Railway (API + Web + PostgreSQL + Redis) |
| Containers | Docker + Docker Compose |

## Project Structure

```
clawsecurity/
├── apps/
│   ├── web/               # Next.js dashboard (11 pages, 14+ components)
│   └── desktop/           # Tauri 2 desktop agent (ClawSec Guard)
│       ├── src-tauri/      # Rust backend (11 modules)
│       └── src/            # React frontend (5 pages, 5 components)
├── packages/
│   ├── api/               # Hono API server (routes, auth, observability, middleware)
│   ├── scanner/           # Scanner orchestrator (3 engines + 12 custom rules + rule registry)
│   ├── fixer/             # Remediation engine (patch, verify, LOC count, redact)
│   ├── payment/           # Stripe subscriptions + USDC (Base L2)
│   ├── worker/            # Temporal workflows + E2B sandbox + log streaming
│   ├── cli/               # clawsec CLI (scan, fix, report)
│   └── shared/            # DB schema, types, utilities, desktop types
├── skills/
│   └── clawsecurity/      # OpenClaw skill (SKILL.md with frontmatter)
├── contracts/             # ClawEscrow.sol + ClawSubscription.sol (Foundry + tests)
├── docs/                  # OpenAPI spec, architecture docs
├── infra/                 # Dockerfiles, deployment configs
├── .github/workflows/     # CI + unified release pipeline
└── DESIGN.md              # Full architecture document
```

## Development

```bash
pnpm install
pnpm dev        # API server (port 3001)
pnpm dev:web    # Frontend (port 3000)
pnpm test       # Run all 1,749 tests
pnpm check      # Type-check all packages
```

Requires Node 22+ and pnpm 10+.

## License

MIT
