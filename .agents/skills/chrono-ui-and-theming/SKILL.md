---
name: chrono-ui-and-theming
description: Use whenever creating or editing UI components, pages, forms, or styles in Chrono Atelier (app/). Enforces theme token alignment, developer-workstation UX, reusable primitives, and accessibility.
---

# Chrono Atelier UI & Theming Standards

## Design Identity
- **Developer-first precision workstation** (Linear / Raycast / Warp rhythm) — frameless hairline dividers (`1px solid var(--border)`), crisp keyboard keycaps (`.dev-kbd`), tabular monospace numerals (`.font-mono-tabular`).
- Avoid nested boxy cards inside cards.

## Theme Token Rule (Zero Hardcoded Colors)
Always style text, surfaces, borders, inputs, and buttons using semantic CSS variables:
- Backgrounds: `var(--canvas)`, `var(--surface)`, `var(--surface-elevated)`, `var(--surface-glass)`
- Text: `var(--ink)`, `var(--ink-muted)`
- Accents/Status: `var(--accent)`, `var(--accent-ink)`, `var(--accent-soft)`, `var(--covered)`, `var(--warning)`, `var(--danger)`
- Borders: `var(--border)`, `var(--border-strong)`
Never hardcode Tailwind palette colors (`text-zinc-400`, `accent-emerald-400`, `bg-black/45`) in components. Always set explicit `color` and `background` on native `<input>`, `<select>`, and `<textarea>` elements.

## Reusable Primitives to Prefer
- `src/components/ui/MetricCard.tsx` — KPI metric display
- `src/components/ui/ProgressBar.tsx` — Horizontal progress / allocation bar
- `src/components/ui/PageHeader.tsx` — Consistent route heading + eyebrow + actions
- `src/components/ui/SegmentedTabs.tsx` — Accessible pill tab switcher
- `src/components/ui/EmptyState.tsx` — Clean zero-data message

## Accessibility & Responsive Rules
- Every icon-only `<Link>` or `<button>` must have an `aria-label`.
- Drawers/modals must set `role="dialog" aria-modal="true"` and close on `Escape`.
- Never place `aria-live="polite"` on timers that tick every second.
- Test layouts at **390px mobile** (horizontal snap strips + floating bottom dock, zero truncated badges).
