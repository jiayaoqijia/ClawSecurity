# ClawSecurity

> Free security scanning for OpenClaw agents and users. Paid remediation at $0.01/LOC.

ClawSecurity is a security scanning and remediation platform built for the [OpenClaw](https://github.com/openclaw/openclaw) ecosystem. It uses an "Ant Colony" architecture -- a central Queen API coordinates a swarm of remote Claude Code worker agents that perform scanning and fixing.

## How It Works

1. **Scan (Free)** -- Submit a repo and get a comprehensive security assessment using 10+ scanning engines (Semgrep, Trivy, osv-scanner, openclaw-security-monitor, and more)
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
| **Inquisitor** | Scans code with 10+ security engines, deduplicates findings |
| **Surgeon** | Generates minimal security patches |
| **Actuary** | Verifies fixes, counts LOC, calculates price |
| **Treasurer** | Processes Stripe/crypto payments, releases patches |

## Security Arsenal

30+ integrated open-source security tools across 5 categories:

- **Agent Security** -- openclaw-security-monitor, Cisco Skill Scanner, Garak, Promptfoo, PyRIT, Giskard
- **Code Scanners** -- Semgrep, Bandit, CodeQL, Bearer, Trivy, Nuclei, SonarQube, Slither
- **Dependency Scanners** -- osv-scanner, Grype, Safety
- **Vulnerability Databases** -- OSV.dev, GitHub Advisory DB, Trickest CVE, OWASP Top 10 for LLMs
- **Remediation Engines** -- OpenRewrite, Aider, Claude Code

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 16, shadcn/ui, Tailwind CSS v4, Recharts, Nivo, Xterm.js |
| API | Hono (TypeScript) |
| Database | PostgreSQL |
| Queue | BullMQ + Temporal |
| Sandbox | E2B / Firecracker microVMs |
| Payment (fiat) | Stripe Meters API |
| Payment (crypto) | USDC escrow on Base L2 (Foundry + Viem) |

## Project Structure

```
clawsecurity/
├── apps/web/           # Next.js dashboard
├── packages/
│   ├── api/            # Hono API server
│   ├── scanner/        # Security scanner orchestrator
│   ├── fixer/          # Remediation engine
│   ├── payment/        # Stripe + crypto payment
│   ├── worker/         # Remote Claude Code worker runtime
│   └── shared/         # Shared types and utilities
├── contracts/          # Solidity escrow contracts (Foundry)
├── openclaw/           # OpenClaw submodule (reference)
├── DESIGN.md           # Full architecture document
└── CLAUDE.md           # Repository guidelines
```

## Development

```bash
pnpm install
pnpm dev        # API server
pnpm dev:web    # Frontend
pnpm test       # Run tests
pnpm check      # Lint + format
```

## License

MIT
