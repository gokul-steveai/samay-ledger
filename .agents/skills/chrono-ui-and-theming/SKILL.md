---
name: chrono-ui-and-theming
description: Use whenever creating or editing UI components, pages, forms, or styles in Chrono Atelier (Samay Ledger). Enforces theme token alignment, developer-workstation UX, reusable primitives, and accessibility.
---

# Chrono Atelier UI & Theming Standards

## Design Identity
- **Modern HRMS workspace** using a labeled 232px desktop sidebar grouped into **My Workspace** (*Home*, *My Timesheet*, *Attendance*, *Leave*, *Directory*, *Reports*, *Settings*) and **Organization** (*Approvals*, *HR Admin*), frameless hairline dividers (`1px solid var(--border)`), crisp keyboard keycaps (`.dev-kbd`), and tabular monospace numerals (`.font-mono-tabular`).
- Avoid nested boxy cards inside cards.
- Public auth pages (`/login`, `/signup`, `/verify-email`, `/invite`) render centered without workspace sidebar, command bar, or Clock In/Out button.
- The top bar displays live PostgreSQL sync state (`Connecting`, `Syncing`, `Live`, `Sync error`) and Clock In/Clock Out controls; never reference IndexedDB.

## Theme Token Rule (Zero Hardcoded Colors)
Always style text, surfaces, borders, inputs, and buttons using semantic CSS variables:
- Backgrounds: `var(--canvas)`, `var(--surface)`, `var(--surface-elevated)`, `var(--surface-glass)`
- Text: `var(--ink)`, `var(--ink-muted)`
- Accents/Status: `var(--accent)`, `var(--accent-ink)`, `var(--accent-soft)`, `var(--covered)`, `var(--covered-soft)`, `var(--warning)`, `var(--warning-soft)`, `var(--danger)`
- Borders: `var(--border)`, `var(--border-strong)`

Never hardcode Tailwind palette colors in components. Always set explicit `color` and `background` on native `<input>`, `<select>`, and `<textarea>` elements.

## Reusable Primitives to Prefer
- `src/components/ui/MetricCard.tsx` - KPI metric display
- `src/components/ui/ProgressBar.tsx` - Horizontal progress / allocation bar
- `src/components/ui/PageHeader.tsx` - Consistent route heading and actions
- `src/components/ui/SegmentedTabs.tsx` - Accessible pill tab switcher
- `src/components/ui/EmptyState.tsx` - Clean zero-data message

## Calendar & Leave UX Rules
- Align monthly calendar strictly **Mon-Sun** with day-mood color coding.
- Disable adding time sessions for future dates (leave may still be scheduled).
- Disable the `off` button when a leave entry already exists on that date and list existing leave entries with delete actions in `DayDetailPanel`.

## Accessibility & Responsive Rules
- Every icon-only `<Link>` or `<button>` must have an `aria-label`.
- Drawers/modals must set `role="dialog" aria-modal="true"` and close on `Escape`.
- Never place `aria-live="polite"` on timers that tick every second.
- Keep layouts usable at **390px mobile** (horizontal scroll wrappers for wide tables, floating bottom dock, no truncated controls).
