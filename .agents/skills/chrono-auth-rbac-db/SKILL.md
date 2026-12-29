---
name: chrono-auth-rbac-db
description: Use whenever editing authentication, email verification, RBAC, PostgreSQL schema, Drizzle migrations, API routes, or Gmail SMTP integration in Chrono Atelier (Samay Ledger).
---

# Chrono Atelier Auth, RBAC, Postgres & Email Standards

## Single Root Admin Governance
- Immutable root admin email: **`gokul.stevesai@gmail.com`** (`ROOT_ADMIN_EMAIL`).
- Only an existing **`admin`** (or `owner`) may appoint or modify another `admin`.
- Use `isSuperAdminUser()` in `src/core/config/rbac.ts` for platform-level actions (creating organizations, viewing all organizations).
- Root admin protection is enforced in both app logic (`canChangeUserRole()`, `DELETE /api/admin/users`) and the database unique partial index `idx_users_single_root_admin` (defined in `src/db/schema.ts` and `db/migrations/drizzle/0000_colossal_bloodscream.sql`).
- Public signup (`POST /api/auth/signup`) **always** assigns `role: 'member'`.

## Authentication & Email Verification
- All application routes require an authenticated, email-verified session (`src/proxy.ts` redirects unauthenticated requests to `/login?next=<path>`).
- Public routes: `/login`, `/signup`, `/verify-email`, `/invite`.
- Store only **SHA-256 hashes** of verification and invitation tokens in dedicated normalized tables (`email_verification_tokens`, `organization_invitations`), never plaintext tokens and never sparse nullable token columns on `users`.
- `POST /api/auth/signup` does **not** issue a session cookie; login returns `403` (`EMAIL_NOT_VERIFIED`) until verified.
- `useAuthStore.can()` must return `false` when unauthenticated (no anonymous `owner` fallback).

## API Route Guards
- Always use `getSessionUser()` or `requirePermission(permission)` from `src/adapters/auth/guards.ts`.
- Never expose secrets to client bundles (never prefix secrets with `NEXT_PUBLIC_`).
- Apply `checkRateLimit()` from `src/lib/rateLimit.ts` to auth, signup, resend, verification, invite, AI, and email routes.
- Never allow overlapping/duplicate leave entries for the same user date range.

## PostgreSQL & Drizzle Rules
- **Single Migration Tool (Drizzle Kit Only):** Edit `src/db/schema.ts` as the sole source of truth, then run `pnpm db:generate` and commit the generated SQL, snapshot, and `db/migrations/drizzle/meta/_journal.json` together. Never hand-write duplicate SQL migration files.
- **Follow 3NF Normalization:** Isolate transient tokens (`email_verification_tokens`, `organization_invitations`) and 1:1 / 1:N policies (`organization_work_policies`, `leave_accrual_policies`) into their own tables with foreign keys, composite primary keys, and indexes.
- **Prefer Drizzle ORM (`getDb()`):** Use Drizzle query builders and `db.transaction(async (tx) => ...)` for new and updated API routes instead of raw `getPool().query()`. Reserve raw SQL for `scripts/db-migrate.mjs` or dense reporting aggregates where typed `sql` fragments are clearer.
- **Standard IDs & Timestamps:** Use RFC 4122 v4 UUIDs (`randomUUID()` / `crypto.randomUUID()`), native `DATE` for calendar days (`work_date`, `start_date`, `end_date`), and UTC `TIMESTAMPTZ` for all instants (`created_at`, `updated_at`, etc.).
- **Supabase + Local Postgres TLS:** Runtime uses `DATABASE_URL` (transaction pooler port `6543` on Supabase); migrations and Drizzle Kit use `DIRECT_URL || DATABASE_URL` (session/direct port `5432`). SSL is disabled for `localhost`/`127.0.0.1`, allows Supabase certs without `NODE_EXTRA_CA_CERTS`, and enforces `rejectUnauthorized: true` everywhere else or when `NODE_EXTRA_CA_CERTS` is configured.
- **Minimal Env Vars:** Keep only active environment variables in `.env.example` (never commit `.env`).

## Email (Gmail SMTP)
- Send through `resolveEmailAdapter()` (`src/adapters/email/registry.ts`) using `GmailSmtpAdapter` (`GMAIL_USER` + 16-char `GMAIL_APP_PASSWORD`).
- Always HTML-escape user-provided strings in email templates.
- Keep `sandbox=""` on any in-app email preview `<iframe>`.
- Never leak raw verification or invite tokens in production API responses (`previewUrl` is dev-only).
