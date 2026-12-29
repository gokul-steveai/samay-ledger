import { NextResponse } from 'next/server'
import { requirePermission } from '@/adapters/auth/guards'
import { repoGetUserOrganizationId } from '@/adapters/auth/repository'
import { getPool, isDatabaseConfigured } from '@/lib/db'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function getDefaultMonthRange(): { from: string; to: string } {
  const now = new Date()
  const y = now.getUTCFullYear()
  const m = String(now.getUTCMonth() + 1).padStart(2, '0')
  const lastDay = new Date(Date.UTC(y, now.getUTCMonth() + 1, 0)).getUTCDate()
  return {
    from: `${y}-${m}-01`,
    to: `${y}-${m}-${String(lastDay).padStart(2, '0')}`,
  }
}

export async function GET(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const auth = await requirePermission('members:manage')
  if ('error' in auth) return auth.error

  const url = new URL(request.url)
  const fallback = getDefaultMonthRange()
  const fromParam = url.searchParams.get('from') ?? fallback.from
  const toParam = url.searchParams.get('to') ?? fallback.to

  if (!DATE_RE.test(fromParam) || !DATE_RE.test(toParam) || fromParam > toParam) {
    return NextResponse.json(
      { error: 'Invalid date range. Use YYYY-MM-DD with from <= to.' },
      { status: 400 },
    )
  }

  const organizationId = await repoGetUserOrganizationId(auth.user.id)
  const pool = getPool()

  const [orgRes, rowsRes] = await Promise.all([
    pool.query<{ id: string; name: string; slug: string }>(
      `SELECT id, name, slug FROM organizations WHERE id = $1 LIMIT 1`,
      [organizationId],
    ),
    pool.query(
      `SELECT
         u.id AS user_id,
         u.name,
         u.email,
         u.role,
         COALESCE(ts.total_minutes, 0) AS total_minutes,
         COALESCE(ts.billable_minutes, 0) AS billable_minutes,
         COALESCE(ts.session_count, 0) AS session_count,
         ts.last_worked_date::text AS last_worked_date,
         COALESCE(le.leave_hours, 0) AS leave_hours,
         COALESCE(le.leave_count, 0) AS leave_count
       FROM users u
       LEFT JOIN (
         SELECT
           user_id,
           SUM(duration_minutes) AS total_minutes,
           SUM(CASE WHEN billable THEN duration_minutes ELSE 0 END) AS billable_minutes,
           COUNT(*)::int AS session_count,
           MAX(work_date) AS last_worked_date
         FROM time_sessions
         WHERE work_date BETWEEN $2::date AND $3::date
         GROUP BY user_id
       ) ts ON ts.user_id = u.id
       LEFT JOIN (
         SELECT
           user_id,
           SUM(hours_credited) AS leave_hours,
           COUNT(*)::int AS leave_count
         FROM leave_entries
         WHERE status <> 'rejected'
           AND start_date <= $3::date
           AND end_date >= $2::date
         GROUP BY user_id
       ) le ON le.user_id = u.id
       WHERE u.organization_id = $1
       ORDER BY total_minutes DESC, u.name ASC`,
      [organizationId, fromParam, toParam],
    ),
  ])

  const employees = rowsRes.rows.map((r) => ({
    userId: String(r.user_id),
    name: String(r.name),
    email: String(r.email),
    role: String(r.role),
    totalMinutes: Number(r.total_minutes),
    billableMinutes: Number(r.billable_minutes),
    sessionCount: Number(r.session_count),
    lastWorkedDate: r.last_worked_date ? String(r.last_worked_date) : null,
    leaveHours: Number(r.leave_hours),
    leaveCount: Number(r.leave_count),
  }))

  const totals = employees.reduce(
    (acc, e) => ({
      totalMinutes: acc.totalMinutes + e.totalMinutes,
      billableMinutes: acc.billableMinutes + e.billableMinutes,
      sessionCount: acc.sessionCount + e.sessionCount,
      leaveHours: acc.leaveHours + e.leaveHours,
      activeEmployees: acc.activeEmployees + (e.sessionCount > 0 ? 1 : 0),
    }),
    {
      totalMinutes: 0,
      billableMinutes: 0,
      sessionCount: 0,
      leaveHours: 0,
      activeEmployees: 0,
    },
  )

  return NextResponse.json({
    organization: orgRes.rows[0] ?? null,
    range: { from: fromParam, to: toParam },
    totals,
    employees,
  })
}
