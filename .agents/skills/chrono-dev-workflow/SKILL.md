---
name: chrono-dev-workflow
description: Use for branching, pull requests, dependency updates, Drizzle migrations, CI/CD pipelines, and Supabase/Vercel deployments in Chrono Atelier (Samay Ledger).
---

# Chrono Atelier Development & Release Workflow

## Package Manager & Tooling Consistency
- Single source of truth: `"packageManager": "pnpm@10.32.0"` in `package.json`.
- **Never** hardcode a competing `version:` in `.github/workflows/*.yml` for `pnpm/action-setup` (let the action read `packageManager`).
- In `Dockerfile`, keep Corepack pinned to match `packageManager` (`corepack prepare pnpm@10.32.0 --activate`).
- Whenever adding or removing dependencies in `package.json`, update `pnpm-lock.yaml` before pushing so CI's `pnpm install --frozen-lockfile` passes.
- Keep `"pnpm": { "onlyBuiltDependencies": ["esbuild"] }` so `drizzle-kit` builds cleanly across pnpm 10+ and Docker.
- Avoid adding deprecated, abandoned, or outdated dependencies; review Dependabot PRs carefully against CI before merging.

## Schema & Migration Workflow
1. Edit `src/db/schema.ts` as the single source of truth.
2. Run `pnpm db:generate` to create the next SQL migration, snapshot, and `_journal.json` entry.
3. Verify the generated SQL file, snapshot, and `db/migrations/drizzle/meta/_journal.json` are all updated and committed together.
4. Ensure table definitions are ordered so foreign key targets are declared before referencing tables (avoid TDZ runtime errors).
5. Apply migrations locally with `pnpm db:migrate` and verify idempotency (second run reports `[skip]`).
6. For Supabase production, run `pnpm db:migrate` with `DIRECT_URL` (port `5432`, or Session pooler on IPv4-only networks). Never run `db:migrate` inside the Vercel build command.

## Branching, PR & Verification Workflow
1. Create a focused feature branch (`feat/<scope>`, `fix/<scope>`, `chore/<scope>`).
2. Run before committing:
   ```bash
   pnpm typecheck && pnpm test && pnpm build
   ```
   (Plus `pnpm exec eslint src` when memory allows.)
3. Use conventional commit messages (`feat(org): ...`, `fix(auth): ...`, `chore(ci): ...`).
4. Before merging a PR, verify all GitHub Actions checks pass:
   - `Typecheck, Lint, Test & Build`
   - `PostgreSQL Migrations (Idempotency)`
   - `Docker Build Check`
5. Never commit `.env`, `.env.local`, credentials, or app passwords (public repository).

## Pre-Release Checklist (Production / Vercel)
- Confirm Vercel runtime uses `DATABASE_URL` (Supabase transaction pooler port `6543`).
- Confirm `AUTH_SECRET`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, and `ROOT_ADMIN_*` are configured in Vercel / GitHub `production` environment secrets.
- Apply new Drizzle migrations to Supabase before or immediately upon deploying code that queries new columns/tables.
