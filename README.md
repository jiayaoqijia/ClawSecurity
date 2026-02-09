# ClawSecurity

> Free security scanning for OpenClaw agents and users. Paid remediation at $0.01/LOC.

ClawSecurity is a security scanning and remediation platform built for the [OpenClaw](https://github.com/openclaw/openclaw) ecosystem. It uses an "Ant Colony" architecture -- a central Queen API coordinates a swarm of remote Claude Code worker agents that perform scanning and fixing.

## How It Works

1. **Scan (Free)** -- Submit a repo and get a comprehensive security assessment using Semgrep, Trivy, and osv-scanner
2. **Preview** -- See a redacted diff showing what will be fixed, with a price quote based on lines of code
3. **Fix (Paid)** -- Pay $0.01 per line of code via Stripe or USDC on Base L2 to unlock the full patch
4. **Apply** -- Download and apply the patch, or let a Claude Code worker apply it automatically

## Architecture

```
Web Dashboard (Next.js)  -->  Queen API (Hono)  -->  Worker Pool (Claude Code)
                                    |
                              BullMQ + Temporal
                                    |
                         Firecracker microVM Sandbox
```

**The Colony:**

| Agent | Role |
|-------|------|
| **Inquisitor** | Scans code with security engines, deduplicates findings |
| **Surgeon** | Generates minimal security patches |
| **Actuary** | Verifies fixes, counts LOC, calculates price |
| **Treasurer** | Processes Stripe/crypto payments, releases patches |

## Current Status

**Phases 1-5 complete.** All packages built, tested, and integrated end-to-end.

| Package | Purpose | Tests |
|---------|---------|-------|
| `@clawsec/shared` | DB schema (Drizzle), types, utilities | 18 |
| `@clawsec/scanner` | Semgrep, Trivy, osv-scanner + 12 custom rules | 66 |
| `@clawsec/fixer` | Patch generation, verification, LOC pricing, redactor | 74 |
| `@clawsec/payment` | Stripe Meters + USDC escrow on Base L2 | 38 |
| `@clawsec/api` | Hono REST API + WebSocket + worker registry + pool management | 125 |
| `@clawsec/worker` | Temporal workflows + E2B sandbox + log streaming | 48 |
| `@clawsec/cli` | `clawsec scan/fix/report` CLI commands | 23 |
| **Total** | | **392** |

**Dashboard** (`apps/web`): Next.js 16 + shadcn/ui, dark-mode-first. Pages: Dashboard, Scans, Scan Detail, Fixes, Fix Preview (react-diff-viewer), Monitor (Xterm.js), Billing. API client with WebSocket streaming, OWASP radar chart, loading skeletons, error boundaries.

**Payment** (`apps/web`): Stripe Checkout flow with success/cancel pages. Wagmi/Viem wallet connection for USDC on Base L2 with approve + deposit escrow flow. Billing dashboard with stats, payment history, method filters, CSV export.

**Worker Pool** (`packages/worker` + `packages/api`): Worker self-registration with heartbeat and stale detection. E2B sandbox integration with local fallback for isolated execution. Redis pub/sub live log streaming to WebSocket/xterm.js terminal. Pool capacity tracking and queue depth monitoring.

**End-to-End Pipeline:** API → BullMQ → Temporal bridge → scan/fix workflows → results.

**Smart Contracts** (`contracts/`): ClawEscrow.sol with Foundry tests.

**Infrastructure:** Dockerfiles (API + worker), Docker Compose (5 services), GitHub Actions CI.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 16, shadcn/ui, Tailwind CSS v4, Recharts, Nivo, Xterm.js |
| API | Hono (TypeScript) |
| Database | PostgreSQL (Drizzle ORM) |
| Queue | BullMQ + Temporal |
| Sandbox | E2B / Firecracker microVMs |
| Payment (fiat) | Stripe Meters API |
| Payment (crypto) | USDC escrow on Base L2 (Foundry + Viem) |
| Testing | Vitest (392 tests) |
| CLI | Commander.js (`clawsec` binary) |
| CI/CD | GitHub Actions |
| Containers | Docker + Docker Compose |

## Project Structure

```
clawsecurity/
├── apps/web/              # Next.js dashboard (8 pages, 14+ components)
├── packages/
│   ├── api/               # Hono API server (routes, services, queue, Temporal bridge)
│   ├── scanner/           # Scanner orchestrator (3 engines + 12 custom rules)
│   ├── fixer/             # Remediation engine (patch, verify, price, redact)
│   ├── payment/           # Stripe Meters + USDC escrow (Base L2)
│   ├── worker/            # Temporal workflows + E2B sandbox + log streaming
│   ├── cli/               # clawsec CLI (scan, fix, report)
│   └── shared/            # DB schema, types, utilities
├── contracts/             # ClawEscrow.sol (Foundry + tests)
├── infra/                 # Dockerfiles, deployment configs
├── .github/workflows/     # CI pipeline
├── openclaw/              # OpenClaw submodule (reference)
└── DESIGN.md              # Full architecture document
```

## Development

```bash
pnpm install
pnpm dev        # API server (port 3001)
pnpm dev:web    # Frontend (port 3000)
pnpm test       # Run all 392 tests
pnpm check      # Type-check all packages
```

Requires Node 22+ and pnpm 10+.

## License

MIT
