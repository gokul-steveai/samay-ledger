---
name: chrono-skills-sync
description: Use after implementing a feature, refactoring architecture, modifying database schema/migrations, auth/RBAC, dependencies, CI/CD, or UI conventions in Chrono Atelier (Samay Ledger) to keep existing .agents/skills/ accurate and up to date when needed.
---

# Chrono Atelier Skills Sync

Run this lightweight check at the end of any meaningful implementation or refactor so project skills never drift out of sync with the codebase.

## When to Run (Trigger Matrix)
Check only the skills mapped to files or behavior you changed:

| Change Area | Skill to Review |
| --- | --- |
| `src/core/`, `src/stores/`, `src/adapters/`, error handling, Next.js conventions, test/build commands | `.agents/skills/chrono-coding-practices/SKILL.md` |
| `src/db/schema.ts`, `db/migrations/`, `src/adapters/auth/`, `src/app/api/auth/`, `src/proxy.ts`, `src/adapters/email/`, `src/lib/db.ts`, `.env.example` | `.agents/skills/chrono-auth-rbac-db/SKILL.md` |
| `organizations`, `organization_invitations`, `organization_work_policies`, `leave_accrual_policies`, `src/app/api/admin/`, `src/components/dashboard/Org*` | `.agents/skills/chrono-org-multi-tenancy/SKILL.md` |
| `src/components/ui/`, `src/components/layout/`, `src/app/globals.css`, theme tokens, layout/UX rules | `.agents/skills/chrono-ui-and-theming/SKILL.md` |
| `package.json`, `pnpm-lock.yaml`, `Dockerfile`, `.github/workflows/`, `drizzle.config.ts`, `scripts/db-migrate.mjs`, deployment process | `.agents/skills/chrono-dev-workflow/SKILL.md` |

If a new cross-cutting domain emerges that does not fit any existing skill, create a new `.agents/skills/chrono-<domain>/SKILL.md` and add a row to the table above.

## Update Rules
1. **Update only when needed:** Edit a skill only when a rule, invariant, architecture boundary, command, file path, or workflow actually changed (or a stale instruction was found). Skip edits for routine bugfixes or copy tweaks.
2. **Verify against the real repo:** Never write speculative instructions. Confirm file paths, package versions, script names, and table names exist before documenting them.
3. **Remove stale claims immediately:** Delete references to removed libraries, old folders, or superseded tools rather than keeping legacy notes alongside new rules.
4. **Stay concise and actionable:** Capture durable conventions and constraints, not line-by-line code summaries or duplicated source code.
5. **Follow project style:** Use clean, plain prose without em-dashes, POC phrasing, or placeholder text. Never include secrets or credentials.

## Quick Sync Checklist
1. Inspect `git diff --name-only` (or the list of files edited in the task).
2. Match changed paths against the Trigger Matrix above.
3. Read only the matched `SKILL.md` file(s).
4. Make targeted edits to fix contradictions, add new durable invariants, or remove obsolete rules (or explicitly skip if nothing drifted).
5. Mention in your final summary which skill(s) were updated, or that no skill updates were needed.
