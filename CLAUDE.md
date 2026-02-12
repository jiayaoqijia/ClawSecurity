# Repository Guidelines

- Repo: https://github.com/alt-research/clawsecurity
- GitHub issues/comments/PR comments: use literal multiline strings or `-F - <<'EOF'` for real newlines; never embed "\\n".

## Project Structure & Module Organization

- Source code: `packages/` (monorepo with pnpm workspaces)
  - `packages/api/` - Hono REST API server + WebSocket + Temporal bridge + billing + webhooks
    - Dynamic scan routes (`/api/v1/dynamic/*`), alert system (`/api/v1/alerts/*`), policy engine (`/api/v1/policies/*`), tool monitoring (`/api/v1/tools/*`, `/api/v1/mcp/*`)
  - `packages/scanner/` - Security scanner orchestrator (Semgrep, Trivy, osv-scanner) + 12 custom rules
  - `packages/fixer/` - Remediation engine (patch generation, verification, LOC counting)
  - `packages/payment/` - Stripe subscriptions + USDC on Base L2
  - `packages/worker/` - Temporal workflows + E2B sandbox + scheduled scans + log streaming
  - `packages/cli/` - `clawsec` CLI tool (scan, fix, report commands)
  - `packages/shared/` - Shared types, DB schema, Drizzle migrations
    - Types: alert, IoEvent, Policy, ToolCall, McpServer, desktop, payment, subscription, scanner, api, common
- Infrastructure: `infra/docker/` (Dockerfiles), `.github/workflows/` (CI)
- Desktop: `apps/desktop/` (Tauri 2 -- Rust backend + React frontend)
  - Rust modules (19): watcher, process_monitor, network_inspector, scanner, skill_scanner, secret_detector, db, sync, rules, tray, commands, monitor_loop, event_bus, alert_pipeline, quarantine, protection, output_monitor, proc_linux, main
  - React pages (8): Dashboard, Monitor, Findings, Alerts, Quarantine, Activity, Rules, Settings
- Frontend: `apps/web/` (Next.js 16 + shadcn/ui + Tailwind CSS v4)
- Smart contracts: `contracts/` (Foundry + Solidity)
- Agent config: `.claude/`, `.agents/`
- Docs: `docs/`, `DESIGN.md`

## Build, Test, and Development Commands

- Runtime baseline: Node **22+**, pnpm **10+**
- Install deps: `pnpm install`
- Type-check/build: `pnpm build` (or `pnpm check` for type-check only)
- Tests: `pnpm test` (vitest, 1749 tests across 160+ test files)
- CLI: `pnpm --filter @clawsec/cli` or `npx clawsec scan <path>`
- Dev API: `pnpm dev` (port 3001)
- Dev frontend: `pnpm dev:web` (port 3000)
- Single package: `pnpm --filter @clawsec/<name> test|check|build`

## Coding Style & Naming Conventions

- Language: TypeScript (ESM). Prefer strict typing; avoid `any`.
- Formatting/linting via Oxlint and Oxfmt; run `pnpm check` before commits.
- Add brief code comments for tricky or non-obvious logic.
- Keep files concise; aim for under ~500 LOC.
- Naming: use **ClawSecurity** for product/app/docs headings; use `clawsec` for CLI command, package/binary, paths, and config keys.

## Testing Guidelines

- Framework: Vitest with V8 coverage thresholds (70% lines/branches/functions/statements).
- Naming: match source names with `*.test.ts`; e2e in `*.e2e.test.ts`.
- Run `pnpm test` before pushing when you touch logic.
- Mock external dependencies (execa, Stripe SDK, Viem) using `vi.mock()`.
- Current: 1749 tests across shared (118), scanner (110), fixer (78), payment (91), api (741), worker (133), cli (63), web (263), desktop (152).

## Commit Rules

- **Never add Co-Authored-By lines for Claude or any AI assistant in commits.** All commits are authored solely by the human committer.
- Follow concise, action-oriented commit messages (e.g., `scanner: add semgrep integration`).
- Group related changes; avoid bundling unrelated refactors.
- Prefer **rebase** when commits are clean; **squash** when history is messy.
- Lint/format churn: auto-resolve formatting-only diffs without asking.

## Security & Configuration Tips

- Never commit or publish real API keys, phone numbers, or live configuration values.
- Use obviously fake placeholders in docs, tests, and examples.
- Environment variables for secrets; use cloud secrets managers in production.

## Agent-Specific Notes

- Never edit `node_modules`.
- When answering questions, respond with high-confidence answers only: verify in code; do not guess.
- **Multi-agent safety:** do **not** create/apply/drop `git stash` entries unless explicitly requested.
- **Multi-agent safety:** do **not** switch branches unless explicitly requested.
- **Multi-agent safety:** scope commits to your own changes only.
- **Multi-agent safety:** when you see unrecognized files, keep going; focus on your changes.

## Deployment

- **Railway** (production): API + Web + PostgreSQL + Redis
  - API: `https://api.clawsecurity.io` (Dockerfile: `infra/docker/Dockerfile.api`)
  - Web: `https://clawsecurity.io` (Dockerfile: `infra/docker/Dockerfile.web`)
  - Deploy via `railway up --service <name> --ci` with project token
- **Docker**: Build locally with `docker build -f infra/docker/Dockerfile.<service> -t clawsec-<service>:test .`
- **CI**: GitHub Actions (`.github/workflows/ci.yml`) -- check (lint/build/test) + docker (build API + Web images)

## Key Architecture Decisions

- See `DESIGN.md` for the full "Ant Colony" architecture and tech stack.
- **API:** Hono (TypeScript) REST + WebSocket (`packages/api/`)
- **DB:** PostgreSQL with Drizzle ORM (`packages/shared/src/db/schema.ts`)
- **Queue:** BullMQ (ingestion) + Temporal (workflow orchestration)
- **Sandbox:** E2B / Firecracker microVMs for isolated scan execution
- **Payment:** Stripe subscriptions (fiat) + USDC on Base L2 (crypto). Three tiers: Free (scans only), Pro (coming soon), Enterprise (coming soon)
- **Frontend:** Next.js 16 + shadcn/ui + Tailwind CSS v4, dark-mode-first
- **UI Components:** react-diff-viewer-continued, Xterm.js, Recharts, Nivo
- **Worker:** Temporal workflows + activities wrapping scanner/fixer (`packages/worker/`)
- **Auth:** JWT (jose) + API key middleware, bcryptjs password hashing (`packages/api/src/middleware/auth.ts`)
- **Observability:** Pino structured logging + Prometheus metrics (prom-client) (`packages/api/src/observability/`)
- **Security:** CSP/HSTS/X-Frame-Options headers, rate limiting, audit logging (`packages/api/src/middleware/`)
- **Live Monitoring:** Event bus (tokio broadcast) + alert pipeline (dedup + action determination) + monitor loop (4 concurrent tasks: process/network/output/event consumer) (`apps/desktop/src-tauri/src/`)
- **I/O Interception:** Dynamic scan service ingests agent events, runs sensitive data detection (30+ secret patterns, PII, financial data), creates alerts (`packages/api/src/services/dynamic-scan-service.ts`)
- **Skill Security:** Skill scanner with trust levels (Trusted/Verified/Unknown/Quarantined/Blocked) and quarantine system (SIGSTOP/SIGCONT/SIGKILL) (`apps/desktop/src-tauri/src/skill_scanner.rs`, `quarantine.rs`)
- **Policy Engine:** Programmable rails (input/output/execution/network/filesystem), condition-action evaluation, OWASP Agentic Top 10 mapping, pre-built templates (`packages/api/src/services/policy-service.ts`)
- **MCP/Tool Monitoring:** Tool registry with risk levels, parameter validation rules, MCP server trust levels, rate limiting (`packages/api/src/routes/tool-calls.ts`, `mcp-servers.ts`)
- **Desktop Agent:** Tauri 2 with 19 Rust modules, 24 IPC commands, offline-first SQLite + cloud sync, event-driven architecture (`apps/desktop/`)

## Phase Completion Status

- Phase 1 (Foundation): Done -- monorepo, all packages, DB schema, API routes, scanner engines, fixer, payment, dashboard
- Phase 2 (Dashboard + Polish): Done -- API client, WebSocket hooks, diff viewer, xterm terminal, Nivo charts, review fixes, 150 tests, Temporal worker
- Phase 3 (Remediation + Integration): Done -- end-to-end pipeline (BullMQ→Temporal bridge), CLI tool, 12 custom Semgrep rules, Docker/CI
- Phase 4 (Payment + Frontend): Done -- Stripe Checkout, Wagmi/USDC wallet, billing dashboard, billing API, 345 tests
- Phase 5 (Worker Pool + Sandbox): Done -- worker registry, pool management, E2B sandbox, live log streaming, monitor dashboard, 392 tests
- Phase 6 (Production Readiness): Done -- JWT/API key auth, Pino logging, Prometheus metrics, security headers, CORS hardening, rate limiting, audit logging, OpenAPI spec, 496 tests
- Phase 7 (Integrations + Automation): Done -- GitHub webhooks (HMAC-SHA256), GitHub OAuth, scheduled scans (cron + Temporal), notifications, report export (JSON/MD/HTML), Drizzle migrations, 628 tests
- Phase 8 (Frontend + CLI): Done -- integrations/schedules/settings pages, API client + hooks, CLI schedule/integration/settings commands, test expansion to 700
- Phase 9 (Hardening + Docs): Done -- GitHub OAuth authorize route, shared type exports, Zod request validation, OpenAPI 3.1 spec update (30+ endpoints), E2E integration tests, unit test expansion to 779
- Phase 10 (Coverage + Features): Done -- GitHub PR comment posting, frontend test infra + API client/utils tests, user-service + WebSocket stream tests, deep test expansion across auth/fixer/worker/scanner to 904
- Phase 11 (Polish + Infrastructure): Done -- OpenClaw plugin integration, DB seed data, frontend component tests (sidebar/settings/integrations/schedules), Playwright E2E tests, Dependabot vuln fixes (nodemailer, esbuild override), deployment configs (Railway/Fly.io), Grafana dashboard, deep test expansion to 1031
- Phase 12 (Production Hardening): Done -- Next.js config (turbopack.root, security headers, API proxy), CI pipeline (build + Playwright), Docker optimization, Redis-backed rate limiter with headers, graceful shutdown + /healthz, plugin wired to real services, worker error recovery (retry/DLQ/circuit breaker), migration rollback, OpenAPI spec sync (auth endpoints), OTEL distributed tracing, Web Vitals, performance benchmarks, 1129 tests
- Phase 13 (Desktop Agent): Done -- Tauri 2 desktop agent (ClawSec Guard) with Rust backend (11 modules: file watcher, process monitor, network inspector, scanner, skill scanner, SQLite DB, cloud sync, rule updater, system tray, IPC commands), React frontend (5 pages, 5 components, zustand store), Anthropic zero-day detection rules (3 Semgrep rules), rule registry with YAML loading and REST API, cloud sync endpoints (findings + activity), desktop types in shared package, finding source/fingerprint columns, agent activity log + rule versions tables, 1219 tests
- Phase 14 (Test Expansion): Done -- deep test coverage across all packages: desktop (+120 tests: all pages/components), web (+127 tests: hooks/components), API (+58 tests: sync service, queue connection, edge cases), backend (+107 tests: worker/payment/scanner/shared), 1632 tests
- Phase 15 (Subscription Billing): Done -- converted from $0.01/LOC per-fix pricing to SaaS subscription tiers (Free/Pro/Enterprise). Stripe recurring subscriptions + USDC crypto option. Subscription DB schema, plan constants, subscription service + middleware + routes, webhook handling, CLI/desktop/web subscription gating, pricing page, billing management, 1749 tests
- Phase 16 (CrowdStrike-Level Security): Done -- Policy engine (programmable rails with 5 rail types, condition-action evaluation, pre-built templates, OWASP Agentic Top 10 mapping), expanded prompt injection detection (50+ patterns across 6 categories), DLP patterns (30+ secret/PII/financial detectors), tool call monitoring (registry, parameter validation, rate limiting), MCP server registry (trust levels, audit trail), web dashboard (alert detail, policy management, tool/MCP monitor, timeline), README rewrite as "CrowdStrike for AI Agents", CLAUDE.md update
