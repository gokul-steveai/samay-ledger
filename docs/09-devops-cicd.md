# 09 - DevOps & CI/CD Pipeline

## Pipeline Overview

| Workflow | Trigger | What It Verifies / Does |
| :--- | :--- | :--- |
| **[CI](../.github/workflows/ci.yml)** | Pull request & push to `main` | 1. Typecheck, ESLint, Vitest, Next.js build<br/>2. Spins up `postgres:17-alpine`, runs `pnpm db:migrate` twice for idempotency<br/>3. Validates multi-stage Docker image build |
| **[CD](../.github/workflows/cd.yml)** | Push to `main` or manual dispatch | 1. Builds & pushes tagged image (`sha-<commit>` + `latest`) to GHCR<br/>2. Runs production DB migrations against `production` environment |
| **[Dependabot](../.github/dependabot.yml)** | Weekly | Groups minor/patch npm updates and updates GitHub Actions / Docker base images |

## Required GitHub Secrets (for `production` environment)

Configure under **Settings -> Environments -> production -> Secrets**:

- `PROD_DATABASE_URL`: Production PostgreSQL connection string
- `ROOT_ADMIN_EMAIL`: `gokul.stevesai@gmail.com`
- `ROOT_ADMIN_NAME`: `Gokul`
- `ROOT_ADMIN_PASSWORD`: Strong initial password (min 10 chars, only used on first seed)

Runtime secrets for the deployed container host (never committed):
- `DATABASE_URL`, `DATABASE_SSL=true`
- `AUTH_SECRET` (min 16 random chars)
- `EMAIL_PROVIDER=gmail`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `EMAIL_FROM`

## Recommended Branch Protection (`main`)
1. Require pull request before merging.
2. Require passing status checks: `Typecheck, Lint, Test & Build`, `PostgreSQL Migrations (Idempotency)`, `Docker Build Check`.
3. Enable `production` environment approval gate before `migrate-production` runs.

## Local Container Run

```bash
docker build -t chrono-atelier .
docker run --rm -p 3000:3000 --env-file .env chrono-atelier
```

## Rollback Strategy
Every image published to GHCR carries an immutable `sha-<commit>` tag. To roll back, redeploy the previous `sha-<commit>` tag. Keep all SQL migrations backward-compatible (expand/contract pattern).
