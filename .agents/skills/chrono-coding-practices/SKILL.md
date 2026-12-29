---
name: chrono-coding-practices
description: Use whenever writing, refactoring, or reviewing code in Chrono Atelier (Samay Ledger). Enforces clean human copy (no emojis/double dashes), Next.js naming conventions, lean components, SOLID/DRY/YAGNI, modern dependencies, minimal comments, professional folder structure, loose coupling, and the verification gate.
---

# Chrono Atelier Coding Practices

## Core Engineering Rules
1. **No Emojis, Double Dashes, or AI-Style Text:** Never use emojis, em-dashes, double-dash prose separators, POC wording, or generic AI filler in code, UI copy, logs, comments, or commit messages. Use plain, concise, product-grade language and constants from `src/core/config/constants.ts`.
2. **Professional Next.js Naming Conventions:**
   - Route folders and URL segments: lowercase kebab-case (`verify-email/`, `time-summary/`, `resend-verification/`).
   - App Router special files: `page.tsx`, `layout.tsx`, `route.ts`, `src/proxy.ts`.
   - React components: `PascalCase.tsx` (`OrgTimeSummaryPanel.tsx`, `AdminCharts.tsx`).
   - Hooks: `useCamelCase.ts` (`useChronoStore.ts`, `useAuthStore.ts`).
   - Utilities, configs, and schemas: `camelCase.ts` (`leaveBalance.ts`, `rbac.ts`, `domain.ts`).
   - Constants: `UPPER_SNAKE_CASE` (`API_ROUTES`, `ROOT_ADMIN_EMAIL`).
   - Avoid single-character variable names (use `row`, `session`, `leave`, `event`, `user`, `entry`, `index`, `policy` instead of `r`, `s`, `l`, `e`, `u`, `i`, `p`).
3. **Avoid Bulky Components:** Keep page files thin orchestrators (roughly 80-200 lines) and split cohesive UI sections or chart primitives into focused components under `src/components/<domain>/`.
4. **Follow DRY, SOLID, and YAGNI:**
   - Single Responsibility (SRP): one clear concern per file, function, or component.
   - Extract shared helpers or UI primitives the **second** time a non-trivial pattern repeats (`requirePermission()`, `MetricCard`, `ProgressBar`, `PageHeader`, `SegmentedTabs`, `EmptyState`).
   - Do not build speculative abstractions, unused wrappers, or dead compatibility shims.
5. **Avoid Deprecated Code & Older Dependencies:**
   - Do not use deprecated APIs or legacy libraries (e.g., use Next.js 16 `src/proxy.ts` instead of `middleware.ts`, Drizzle ORM instead of hand-written SQL migrations, native `crypto.randomUUID()` instead of custom ID generators).
   - Do not reintroduce removed dependencies such as `idb`, IndexedDB, `localStorage`, or `sessionStorage` for domain data.
6. **Avoid Unnecessary Docstrings & Comments:**
   - Write self-documenting code with clear names and types.
   - Add comments or docstrings only when genuinely required to explain a non-obvious invariant, security boundary, race condition, or external quirk. Never narrate what the code already says.
7. **Professional Project Structure:**
   - `src/app/` - App Router pages and API route handlers only.
   - `src/components/<domain>/` - Reusable UI (`ui/`, `layout/`, `dashboard/`, `ledger/`, `leave/`, `reports/`, `command/`, `providers/`).
   - `src/core/` - Pure domain config, contracts, Zod schemas, and DST-safe utilities (`config/`, `contracts/`, `schemas/`, `utils/`).
   - `src/adapters/` - External boundaries (`auth/`, `email/`, `ai/`, `sync/`).
   - `src/db/` - Drizzle schema (`schema.ts`) and database client (`index.ts`).
   - `src/lib/` - Server infrastructure helpers (`db.ts`, `rateLimit.ts`).
   - `src/stores/` - Client Zustand stores.
   - `db/migrations/drizzle/` - Drizzle-generated migrations, snapshots, and `_journal.json`.
   - `scripts/` - Operational Node scripts (`db-migrate.mjs`).
8. **Organized, Loosely Coupled, Production-Grade Code:**
   - Keep strict layer boundaries: UI never imports `pg`, `drizzle-orm`, `nodemailer`, or provider SDKs directly.
   - Program against interfaces in `src/core/contracts/` and adapter registries (`resolveEmailAdapter()`).
   - Use strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`). Never use `any` or `as never`. Infer types from Zod schemas (`z.infer<typeof Schema>`).
   - Keep domain calculations pure and DST-safe in `src/core/utils/` (calendar days as `YYYY-MM-DD`, instants as UTC `TIMESTAMPTZ`).

## React 19 & Next.js 16 Purity
- Never call `setState` synchronously inside `useEffect` or call `Date.now()` directly during render; use lazy `useState(() => ...)` initializers or derived values.
- Wrap components calling `useSearchParams()` inside `<Suspense>`.

## Error Handling
- Validate every API payload with Zod v4 (`z.email()`, regex checks, finite bounds).
- Never swallow unexpected database errors as `400`; log server-side and return `500`.
- Return explicit `401`, `403`, `404`, `409`, and `429` HTTP statuses.

## Mandatory Verification Gate
Before claiming any code change passes, run from the repository root:
```bash
pnpm typecheck && pnpm test && pnpm build
```
Run `pnpm exec eslint src` whenever ESLint fits within available memory. Confirm zero errors.
