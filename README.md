# Chrono Atelier

A local-first, customizable time tracking and reporting application built with Next.js (App Router), React 19, TypeScript, Tailwind CSS v4, PostgreSQL, and Gmail SMTP.

## Features

- **Weekly Tracker (`/`)**
  - Live check-in/out stopwatch with multi-tab sync (`BroadcastChannel`).
  - Start a session from a specific time (live backdated timer or explicit start/end range).
  - Natural-language quick log (offline heuristic parser).
  - 24-hour timeline ribbon and Mon-Sun week matrix with day mood colors.
  - Future dates cannot have time logged (leave can still be scheduled ahead).
  - Keyboard shortcuts: `C` (start/stop), `T` (today), `[` / `]` (shift week), `Cmd+K` / `Ctrl+K` (command palette).
- **Monthly Calendar (`/monthly`)**
  - Fixed Mon-Sun calendar grid with distinct color moods for Covered, In progress, Leave, Missed, Off day, and Upcoming.
  - Click any date to view, add, delete (with Undo), or mark leave.
- **Leave & Balance Management (`/leave`)**
  - Transactional PTO, Sick, and Half-day balances with an immutable audit log.
  - Applying or cancelling leave automatically debits or refunds days and blocks negative balances.
- **Reports & Email (`/insights`)**
  - Four report modes: **Weekly**, **Monthly**, **Short-Time Alert**, and **Upcoming Days**.
  - Period navigator (`<` / `>` / `Current`) for previous weeks and months.
  - Inline review and editing of time and leave before sending.
  - Draft saving, auto-draft notes, toggleable report sections, theme matching, multi-recipient support, sandboxed HTML preview, and Gmail SMTP delivery.
- **Personal Dashboard (`/dashboard`)**
  - 30-day totals, billable ratio, target hit rate, active streak, average session duration, 14-day velocity bar chart, category breakdown, and capture source mix.
- **Administration (`/admin`)**
  - Role-gated workspace view for managing members, inspecting PostgreSQL and email health, verifying Gmail SMTP, and reviewing delivery audit logs.
  - Single immutable root admin (`gokul.stevesai@gmail.com`) protected by both application logic and a PostgreSQL trigger. Only an existing admin can appoint another admin.
- **Settings & Theme Studio (`/settings`)**
  - Weekday target presets, custom daily targets, RBAC role overview, JSON backup export/import, and four switchable themes (`Obsidian Signal`, `Alabaster Ledger`, `Glacier Glass`, `Solar Drift`) with surface, radius, density, accent, and widget controls.
- **Authentication (`/login`, `/signup`)**
  - `scrypt` password hashing and HMAC-SHA256 `HttpOnly` session cookies.
  - Public signup always assigns the `member` role.

## Tech Stack

- **Framework:** Next.js 16 (Turbopack, App Router), React 19, TypeScript (strict)
- **Styling:** Tailwind CSS v4, semantic CSS variables, `lucide-react`
- **State & Storage:** Zustand, IndexedDB (`idb`), PostgreSQL (`pg`)
- **Validation & Utils:** Zod v4, `cmdk`, `sonner`, `mitt`
- **Email:** Gmail SMTP via `nodemailer`
- **Testing & Lint:** Vitest, ESLint (flat config)

## Quick Start

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Open `http://localhost:3000`. Without `DATABASE_URL`, the app runs in local-first mode using IndexedDB.

### Demo Accounts (Development Only)

When running in development (or with `ENABLE_DEMO_ACCOUNTS=true` and no `DATABASE_URL`):
- Owner: `owner@chrono.dev` / `chrono123`
- Member: `member@chrono.dev` / `chrono123`

## Environment Variables

See `.env.example` for the full list. Key settings:

```env
# PostgreSQL (optional for local-only mode, required for cloud/team persistence)
DATABASE_URL=postgres://chrono:chrono_local_dev_password@localhost:5432/chrono_atelier
DATABASE_SSL=false

# Root admin seeded by pnpm db:migrate
ROOT_ADMIN_EMAIL=gokul.stevesai@gmail.com
ROOT_ADMIN_NAME=Gokul
ROOT_ADMIN_PASSWORD=change-this-strong-password

# Session signing secret (required in production, min 16 chars)
AUTH_SECRET=replace-with-random-secret

# Gmail SMTP (use a 16-character Google App Password)
EMAIL_PROVIDER=gmail
GMAIL_USER=youraddress@gmail.com
GMAIL_APP_PASSWORD=xxxxxxxxxxxxxxxx
EMAIL_FROM=Chrono Atelier <youraddress@gmail.com>
```

> After changing `.env` or `.env.local`, restart `pnpm dev` so Next.js reloads the variables.

## PostgreSQL Setup

```bash
docker compose up -d
pnpm db:migrate
```

Migrations live in `db/migrations/`:
- `0001_init.sql`: `users`, `time_sessions`, `leave_entries`, `digest_logs`, `user_settings`, `schema_migrations`, single root-admin unique index and protection trigger.
- `0002_leave_balances.sql`: `leave_balances` (non-negative check constraint) and `leave_audit_logs`.

## Scripts

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Start the Next.js development server |
| `pnpm build` | Build for production |
| `pnpm start` | Start the production server |
| `pnpm typecheck` | Run `tsc --noEmit` |
| `pnpm lint` | Run ESLint |
| `pnpm test` | Run Vitest unit tests |
| `pnpm db:migrate` | Apply SQL migrations and seed the root admin |

## Project Structure

```text
.agents/skills/    # Repo-local coding, UI/theming, and auth/RBAC/DB guidelines
db/migrations/     # Versioned PostgreSQL schema migrations
docs/              # Architecture decisions, diagrams, and review notes
public/            # Static assets and web manifest
scripts/           # Database migration runner
src/
  adapters/        # Storage (IndexedDB), Auth (Postgres/dev), Email (Gmail), AI, Sync
  app/             # App Router pages and API route handlers
  components/      # Domain panels (dashboard, ledger, leave, reports, layout) and UI primitives
  core/            # Config, constants, RBAC rules, schemas, contracts, pure utils
  lib/             # Database pool, rate limiter, quick-log helper, class merge
  stores/          # Zustand client stores
```

## API Routes

- `GET /api/health` - Database, email, and AI configuration status
- `POST /api/auth/login` | `POST /api/auth/signup` | `POST /api/auth/logout` | `GET,PATCH /api/auth/me`
- `GET,PUT /api/ledger/sync` - Atomic PostgreSQL sync for authenticated user data
- `GET,POST /api/leave/balance` - Transactional leave balance updates and audit log
- `POST /api/ai/parse-entry` - Natural-language session parsing
- `POST /api/email/send-digest` - Render preview or send report via Gmail SMTP (requires sign-in and `digests:send` permission)
- `POST /api/email/test` - Verify Gmail SMTP credentials (requires sign-in and `digests:send` permission)
