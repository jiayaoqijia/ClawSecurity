# ClawSecurity Infrastructure

Deployment configs and infrastructure for ClawSecurity services.

## Services

| Service | Port | Description |
|---------|------|-------------|
| API     | 3001 | Hono REST API + WebSocket |
| Worker  | -    | Temporal workflow worker (scan/fix pipelines) |
| Web     | 3000 | Next.js frontend dashboard |

## Deployment Targets

- **Railway:** `infra/railway.toml` -- deploys all three services
- **Fly.io:** `infra/fly.toml` -- API service (deploy worker/web separately with `fly.worker.toml` etc.)
- **Docker:** `infra/docker/Dockerfile.api`, `infra/docker/Dockerfile.worker`

## Required Environment Variables

### Core Infrastructure

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@host:5432/clawsec` |
| `REDIS_URL` | Redis connection string (BullMQ) | `redis://host:6379` |
| `TEMPORAL_ADDRESS` | Temporal server address | `temporal.example.com:7233` |
| `JWT_SECRET` | Secret for signing JWT auth tokens | (random 64-char hex string) |
| `E2B_API_KEY` | E2B sandbox API key for isolated execution | `e2b_...` |

### Stripe (Fiat Payments)

| Variable | Description | Example |
|----------|-------------|---------|
| `STRIPE_SECRET_KEY` | Stripe API secret key | `sk_live_...` |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret | `whsec_...` |

### GitHub Integration

| Variable | Description | Example |
|----------|-------------|---------|
| `GITHUB_CLIENT_ID` | OAuth app client ID | (from GitHub Settings > Developer) |
| `GITHUB_CLIENT_SECRET` | OAuth app client secret | (from GitHub Settings > Developer) |
| `GITHUB_ACCESS_TOKEN` | PAT for repo cloning and PR creation | `ghp_...` |
| `GITHUB_WEBHOOK_SECRET` | Secret for verifying GitHub webhooks | (random string) |

### Email Notifications

| Variable | Description | Example |
|----------|-------------|---------|
| `SMTP_HOST` | SMTP server hostname | `smtp.sendgrid.net` |
| `SMTP_PORT` | SMTP server port | `587` |
| `SMTP_USER` | SMTP auth username | `apikey` |
| `SMTP_PASS` | SMTP auth password | `SG.xxxxx` |
| `SMTP_FROM` | Sender email address | `alerts@clawsecurity.dev` |

### Base L2 / Crypto Payments

| Variable | Description | Example |
|----------|-------------|---------|
| `BASE_RPC_URL` | Base L2 RPC endpoint | `https://mainnet.base.org` |
| `ESCROW_CONTRACT_ADDRESS` | Deployed USDC escrow contract address | `0x...` |
| `TREASURY_PRIVATE_KEY` | Private key for treasury operations | `0x...` |

## Docker

Build and run locally:

```bash
# API
docker build -f infra/docker/Dockerfile.api -t clawsec-api .
docker run -p 3001:3001 --env-file .env clawsec-api

# Worker
docker build -f infra/docker/Dockerfile.worker -t clawsec-worker .
docker run --env-file .env clawsec-worker
```

## Monitoring

Grafana dashboards and Prometheus datasource configs are in `infra/grafana/`.
The API exposes a `/metrics` endpoint in Prometheus format.
