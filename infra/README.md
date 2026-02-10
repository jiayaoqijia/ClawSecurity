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

## CI/CD

GitHub Actions (`.github/workflows/ci.yml`) runs on every push and pull request to `main`.

### Jobs

| Job | Trigger | Description |
|-----|---------|-------------|
| `check` | push + PR | Install deps, lint (`pnpm check`), build, run all tests |
| `docker` | push + PR (after check) | Build API and Web Docker images |
| `deploy` | push to main only (after check) | Deploy API and Web to Railway |

### Deploy Setup

The `deploy` job requires a `RAILWAY_TOKEN` secret in GitHub repository settings:

1. Go to **Settings > Secrets and variables > Actions** in your GitHub repo
2. Add a repository secret named `RAILWAY_TOKEN` with your Railway project token
3. The deploy job uses the `production` environment -- optionally configure environment protection rules

Deployments run `railway up --detach --service <name>` for both `api` and `web` services.

## GitHub OAuth Setup

ClawSecurity supports GitHub OAuth for user authentication. The flow is:

1. User visits `GET /api/v1/auth/github` (redirect) or `GET /api/v1/auth/github/authorize` (JSON)
2. User authorizes the app on GitHub
3. GitHub redirects to the callback URL with a `code` and `state` parameter
4. The API exchanges the code for an access token, fetches user profile, and returns a JWT

### Creating a GitHub OAuth App

1. Go to [GitHub Settings > Developer settings > OAuth Apps](https://github.com/settings/developers)
2. Click **New OAuth App**
3. Fill in:
   - **Application name:** `ClawSecurity` (or your preferred name)
   - **Homepage URL:** `https://web-production-f28d5.up.railway.app` (or your domain)
   - **Authorization callback URL:** `https://api-production-369f.up.railway.app/api/v1/auth/github/callback`
4. Click **Register application**
5. Copy the **Client ID** and generate a **Client secret**

### Required Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `GITHUB_CLIENT_ID` | OAuth App client ID | `Iv1.abc123def456` |
| `GITHUB_CLIENT_SECRET` | OAuth App client secret | `abcdef0123456789...` |
| `GITHUB_REDIRECT_URI` | OAuth callback URL | See below |

**Production callback URL:**
```
https://api-production-369f.up.railway.app/api/v1/auth/github/callback
```

**Local development callback URL:**
```
http://localhost:3001/api/v1/auth/github/callback
```

### Setting Environment Variables in Railway

1. Open the [Railway dashboard](https://railway.app)
2. Select the **api** service in your ClawSecurity project
3. Go to **Variables**
4. Add `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `GITHUB_REDIRECT_URI`
5. Railway will automatically redeploy the service

For local development, add these to a `.env` file at the project root (never commit this file).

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

## Desktop Builds

The desktop app (ClawSec Guard) is built with Tauri 2. Release builds are automated via `.github/workflows/desktop-release.yml`.

### Automated Releases

Push a tag matching `desktop-v*` to trigger a release build:

```bash
git tag desktop-v0.1.0
git push origin desktop-v0.1.0
```

This builds binaries for Linux (`.deb`, `.AppImage`), macOS (`.dmg`, aarch64 + x86_64), and Windows (`.msi`, `.exe`). Binaries are attached to a draft GitHub release.

You can also trigger a build manually from the **Actions** tab using workflow_dispatch.

### Local Development

```bash
# Install Rust (if not already installed)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Linux: install system dependencies
sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf

# Build shared package first
pnpm --filter @clawsec/shared build

# Run in dev mode
cd apps/desktop && pnpm tauri dev

# Build release binary
cd apps/desktop && pnpm tauri build
```

## Monitoring

Grafana dashboards and Prometheus datasource configs are in `infra/grafana/`.
The API exposes a `/metrics` endpoint in Prometheus format.
