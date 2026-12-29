---
name: chrono-org-multi-tenancy
description: Use whenever editing organizations, invitations, working schedules, leave accrual policies, or admin management features (users, leaves, timesheets) in Chrono Atelier.
---

# Organization & Multi-Tenancy Standards

## Hierarchy & Tenant Isolation
- Every employee in `users` belongs to an `organization_id` (FK to `organizations.id ON DELETE RESTRICT`).
- **Super Admin** (`isSuperAdminUser()`): can create organizations (`POST /api/admin/organizations`), list all organizations (`GET /api/admin/organizations`), and invite users into any organization.
- **Admin / Owner** (`members:manage`): strictly scoped to their **own** `organization_id` resolved from the database (`repoGetUserOrganizationId(auth.user.id)`), never trusted from client request bodies.
- Never allow cross-organization reads, updates, or deletes on users, invitations, leaves, leave balances, policies, or timesheets.

## Normalized Policy Tables
- **`organization_work_policies`** (1:1 per org): `timezone`, `week_starts_on` (`1` Mon / `0` Sun), atomic `mon_hours`..`sun_hours`.
- **`leave_accrual_policies`** (composite PK `(organization_id, leave_type)`): accruable types are **only `pto` and `sick`**, with `accrual_frequency` (`monthly`, `quarterly`, `half_yearly`, `annual`), `accrual_days_per_month` (days credited per cycle), `annual_cap_days`, `carry_forward_limit_days`, and `last_accrued_at`.
- **`half_day` settles from `pto`:** deducts `0.5` days from `pto` and credits half of the scheduled working day hours.
- **`organization_holidays`** (unique `(organization_id, holiday_date)`): org-wide public holidays / days off managed by Admin via `/api/admin/holidays`. Not an accrual; if an employee works on a day off, Admin grants `+1` bonus PTO day.
- **Scheduled accrual cron:** `/api/cron/leave-accrual` (configured in `vercel.json`, secured by `CRON_SECRET` or Admin session) credits eligible balances atomically and logs `leave_audit_logs`.
- When creating a new organization, seed its default `organization_work_policies` and `leave_accrual_policies` (`pto` and `sick`) inside the same database transaction.

## Admin Management Capabilities (`/admin`)
- **Users:** List org members, change roles (`PATCH /api/auth/me` with `canChangeUserRole()`), invite/revoke (`GET`/`POST`/`DELETE /api/admin/invitations`), and remove non-root members (`DELETE /api/admin/users`). Never allow deleting self or root admin.
- **Time Summary:** `GET /api/admin/time-summary?from=YYYY-MM-DD&to=YYYY-MM-DD` for aggregated org KPIs and per-employee totals.
- **Timesheets:** `GET`/`POST`/`PATCH`/`DELETE /api/admin/timesheets` for full CRUD on employee time entries inside the admin's org.
- **Leaves:** `GET`/`PATCH`/`DELETE /api/admin/leaves` to approve, reject, delete, or adjust balances. Every status change or deletion that affects a non-holiday balance must update `leave_balances` and append a `leave_audit_logs` row inside the **same transaction**.
- **Invitations:** `organization_invitations` stores only SHA-256 `token_hash` (7-day expiry). Accepting an invite (`POST /api/auth/invite`) atomically marks `accepted_at`, creates a verified user in the invited `organization_id` with the invited `role`, and starts a session.
- **Unified Audit Logs:** Record org-scoped events in `audit_logs` (indexed by `(organization_id, created_at)` and `(organization_id, category)`) via `writeAuditLog()` from `src/adapters/audit/logger.ts`. Categories: `leave`, `user`, `timesheet`, `policy`, `holiday`, `organization`, `email`, `auth`. Viewable via `GET /api/admin/audit-logs` and the **Audit Logs** tab in `/admin`.
