---
name: chrono-auth-rbac-db
description: Use whenever editing authentication, RBAC, PostgreSQL schema/migrations, API routes, or Gmail SMTP integration in Chrono Atelier (app/).
---

# Chrono Atelier Auth, RBAC, Postgres & Email Standards

## Single Root Admin Governance
- Immutable root admin email: **`gokul.stevesai@gmail.com`** (`ROOT_ADMIN_EMAIL`).
- Only an existing **`admin`** (or `owner`) may appoint another `admin`.
- Root admin protection is enforced at **both** layers:
  1. Application logic: `canChangeUserRole()` in `src/core/config/rbac.ts`.
  2. Database layer: unique partial index `idx_users_single_root_admin` + trigger `trg_protect_root_admin` in `db/migrations/0001_init.sql`.
- Public signup (`POST /api/auth/signup`) **always** assigns `role: 'member'`.

## API Route Guards
- Always use `getSessionUser()` or `requirePermission(permission)` from `src/adapters/auth/guards.ts`.
- Never accept raw secrets in client bundles (never prefix secrets with `NEXT_PUBLIC_`).
- Validate every API request body with Zod v4 (`z.email()`, strict color regexes for email HTML).
- Apply `checkRateLimit()` from `src/lib/rateLimit.ts` to AI, email, and verification routes.

## PostgreSQL Rules
- **Single Migration Tool (Drizzle Kit Only):** Edit `src/db/schema.ts` as the sole source of truth, then run `pnpm db:generate` (CI/prod) or `pnpm db:push` (local dev). Never hand-write duplicate SQL migration files.
- Use parameterized queries (`$1, $2, ...`) or Drizzle query builders exclusively and wrap multi-table writes in `BEGIN` / `COMMIT` / `ROLLBACK` / `db.transaction()`.
- Never hardcode passwords (`ROOT_ADMIN_PASSWORD` and `AUTH_SECRET` come strictly from env).

## Email (Gmail SMTP)
- Send through `resolveEmailAdapter()` (`src/adapters/email/registry.ts`) using `GmailSmtpAdapter` (`GMAIL_USER` + 16-char `GMAIL_APP_PASSWORD`).
- Escape all user-provided strings in `renderDigestHtml()`.
- Keep `sandbox=""` on any in-app email preview `<iframe>`.
