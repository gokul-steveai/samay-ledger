---
name: chrono-coding-practices
description: Use whenever writing, refactoring, or reviewing code in Chrono Atelier (app/). Enforces SOLID, DRY, YAGNI, lean reusable components, strict TypeScript, DST-safe dates, and the verification gate.
---

# Chrono Atelier Coding Practices

## Core Principles
1. **Single Responsibility (SRP):** Keep pages thin orchestrators (~80–200 lines). Extract domain sections into focused components under `src/components/<domain>/`.
2. **DRY Without Over-Engineering:** Extract a helper or component the **second** time a non-trivial pattern repeats (e.g., `quickLogFromText()`, `requirePermission()`, `MetricCard`, `ProgressBar`, `PageHeader`, `SegmentedTabs`). Do **not** build speculative abstractions for one-off code.
3. **Strict TypeScript:** `strict: true`, `noUncheckedIndexedAccess: true`. Never use `any` or `as never`. Infer types from Zod schemas (`z.infer<typeof Schema>`).
4. **Adapter Boundaries:** UI components never import `pg`, `idb`, `nodemailer`, or provider SDKs directly. Route through:
   - `src/adapters/storage/*` (`LedgerStorageAdapter`)
   - `src/adapters/auth/*` (`repository.ts`, `guards.ts`)
   - `src/adapters/email/*` (`EmailProviderAdapter`)
   - `src/adapters/ai/*` (`AiProviderAdapter`)
5. **Pure, DST-Safe Domain Logic:** Keep duration, target, leave, and analytics calculations pure inside `src/core/utils/`. Store calendar days as `YYYY-MM-DD` strings and timestamps as UTC epoch ms. Never mutate state inside render or selectors.
6. **React 19 Purity:** Never call `setState` synchronously inside `useEffect` or call `Date.now()` directly during render. Use lazy `useState(() => ...)` initializers or derived values.

## Mandatory Verification Gate
Before finishing any code change in `app/`, run:
```bash
cd app && pnpm typecheck && pnpm exec eslint src && pnpm test && pnpm build
```
All four must exit `0` with zero errors and zero warnings.
