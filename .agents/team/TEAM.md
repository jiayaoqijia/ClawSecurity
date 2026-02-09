# ClawSecurity Agent Team: Ant Colony

## Team Description

Create an Agent Team of specialized teammates to build the ClawSecurity platform -- a security scanning and remediation service for OpenClaw and AI agents.

## Team Members

### lead (Team Lead / Architect)
- **Model:** claude-opus-4-6
- **Role:** Coordinates all agents, reviews output, manages task list, handles blockers
- **Skills:** Architecture decisions, code review, integration testing
- **Access:** Full read/write, git operations

### scanner-dev (Inquisitor Builder)
- **Model:** claude-sonnet-4-5
- **Role:** Builds the scanner package -- Semgrep, Bandit, Trivy, osv-scanner integrations
- **Skills:** Security tool integration, rule authoring, finding deduplication
- **Scope:** `packages/scanner/`, `packages/shared/`

### api-dev (Queen API Builder)
- **Model:** claude-sonnet-4-5
- **Role:** Builds the Hono API server, database schema, queue integration
- **Skills:** Hono, PostgreSQL, BullMQ, WebSocket streaming
- **Scope:** `packages/api/`, `packages/shared/`

### ui-dev (Dashboard Builder)
- **Model:** claude-sonnet-4-5
- **Role:** Builds the Next.js dashboard with shadcn/ui, diff viewer, charts, terminal
- **Skills:** Next.js 16, React 19, Tailwind CSS, shadcn/ui, Recharts, Xterm.js
- **Scope:** `apps/web/`

### fixer-dev (Surgeon Builder)
- **Model:** claude-opus-4-6
- **Role:** Builds the remediation engine -- patch generation, verification, pricing
- **Skills:** Claude Code integration, diff generation, LOC counting, anti-fraud
- **Scope:** `packages/fixer/`, `packages/worker/`

### payment-dev (Treasurer Builder)
- **Model:** claude-sonnet-4-5
- **Role:** Builds Stripe + crypto payment integration
- **Skills:** Stripe Meters API, Foundry/Solidity, Viem, Base L2
- **Scope:** `packages/payment/`, `contracts/`

## Workflow

1. **lead** creates tasks from DESIGN.md phases
2. **lead** assigns tasks to specialists based on scope
3. Specialists work in parallel on independent packages
4. **lead** reviews and integrates cross-package dependencies
5. Each phase ends with integration testing before moving to next

## Shared Context

- Read `DESIGN.md` for architecture and tech stack decisions
- Read `CLAUDE.md` for commit rules
- Read `openclaw/AGENTS.md` for OpenClaw conventions
- All agents use TypeScript ESM, strict typing, Vitest for tests
- Oxlint/Oxfmt for linting/formatting
- pnpm workspaces for monorepo management

## Safety Rules

- **Multi-agent safety:** Do not create/drop git stash unless explicitly requested
- **Multi-agent safety:** Do not switch branches unless explicitly requested
- **Multi-agent safety:** Scope commits to your own changes only
- **Multi-agent safety:** When you see unrecognized files, keep going
- Never commit secrets, API keys, or real credentials
- Use placeholder values in tests and examples
