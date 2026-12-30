import { and, asc, between, eq, gte, lte, ne, sql } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { getDb, schema } from '@/db'
import { withTenantRoute } from '@/lib/tenantContext'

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
  return withTenantRoute('members:manage', async (context) => {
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

    try {
      const organizationId = context.organizationId
      const db = getDb()

      const [[org], orgUsers, sessionAgg, leaveAgg, dailyRows, categoryRows, leaveTypeRows] =
        await Promise.all([
          db
            .select({
              id: schema.organizations.id,
              name: schema.organizations.name,
              slug: schema.organizations.slug,
            })
            .from(schema.organizations)
            .where(eq(schema.organizations.id, organizationId))
            .limit(1),
          db
            .select({
              id: schema.users.id,
              name: schema.users.name,
              email: schema.users.email,
              role: schema.organizationMemberships.role,
            })
            .from(schema.organizationMemberships)
            .innerJoin(schema.users, eq(schema.users.id, schema.organizationMemberships.userId))
            .where(
              and(
                eq(schema.organizationMemberships.organizationId, organizationId),
                eq(schema.organizationMemberships.status, 'active'),
              ),
            )
            .orderBy(asc(schema.users.name)),
          db
            .select({
              userId: schema.timeSessions.userId,
              totalMinutes: sql<number>`COALESCE(SUM(${schema.timeSessions.durationMinutes}), 0)`,
              billableMinutes: sql<number>`COALESCE(SUM(CASE WHEN ${schema.timeSessions.billable} THEN ${schema.timeSessions.durationMinutes} ELSE 0 END), 0)`,
              sessionCount: sql<number>`COUNT(*)::int`,
              lastWorkedDate: sql<string | null>`MAX(${schema.timeSessions.workDate})::text`,
            })
            .from(schema.timeSessions)
            .innerJoin(schema.users, eq(schema.users.id, schema.timeSessions.userId))
            .where(
              and(
                eq(schema.timeSessions.organizationId, organizationId),
                between(schema.timeSessions.workDate, fromParam, toParam),
              ),
            )
            .groupBy(schema.timeSessions.userId),
          db
            .select({
              userId: schema.leaveEntries.userId,
              leaveHours: sql<number>`COALESCE(SUM(${schema.leaveEntries.hoursCredited}), 0)`,
              leaveCount: sql<number>`COUNT(*)::int`,
            })
            .from(schema.leaveEntries)
            .innerJoin(schema.users, eq(schema.users.id, schema.leaveEntries.userId))
            .where(
              and(
                eq(schema.leaveEntries.organizationId, organizationId),
                ne(schema.leaveEntries.status, 'rejected'),
                lte(schema.leaveEntries.startDate, toParam),
                gte(schema.leaveEntries.endDate, fromParam),
              ),
            )
            .groupBy(schema.leaveEntries.userId),
          db
            .select({
              workDate: schema.timeSessions.workDate,
              totalMinutes: sql<number>`COALESCE(SUM(${schema.timeSessions.durationMinutes}), 0)`,
              billableMinutes: sql<number>`COALESCE(SUM(CASE WHEN ${schema.timeSessions.billable} THEN ${schema.timeSessions.durationMinutes} ELSE 0 END), 0)`,
              sessionCount: sql<number>`COUNT(*)::int`,
            })
            .from(schema.timeSessions)
            .innerJoin(schema.users, eq(schema.users.id, schema.timeSessions.userId))
            .where(
              and(
                eq(schema.timeSessions.organizationId, organizationId),
                between(schema.timeSessions.workDate, fromParam, toParam),
              ),
            )
            .groupBy(schema.timeSessions.workDate)
            .orderBy(asc(schema.timeSessions.workDate)),
          db
            .select({
              category: schema.timeSessions.category,
              totalMinutes: sql<number>`COALESCE(SUM(${schema.timeSessions.durationMinutes}), 0)`,
              sessionCount: sql<number>`COUNT(*)::int`,
            })
            .from(schema.timeSessions)
            .innerJoin(schema.users, eq(schema.users.id, schema.timeSessions.userId))
            .where(
              and(
                eq(schema.timeSessions.organizationId, organizationId),
                between(schema.timeSessions.workDate, fromParam, toParam),
              ),
            )
            .groupBy(schema.timeSessions.category)
            .orderBy(sql`SUM(${schema.timeSessions.durationMinutes}) DESC`),
          db
            .select({
              type: schema.leaveEntries.type,
              entryCount: sql<number>`COUNT(*)::int`,
              totalHours: sql<number>`COALESCE(SUM(${schema.leaveEntries.hoursCredited}), 0)`,
            })
            .from(schema.leaveEntries)
            .innerJoin(schema.users, eq(schema.users.id, schema.leaveEntries.userId))
            .where(
              and(
                eq(schema.leaveEntries.organizationId, organizationId),
                ne(schema.leaveEntries.status, 'rejected'),
                lte(schema.leaveEntries.startDate, toParam),
                gte(schema.leaveEntries.endDate, fromParam),
              ),
            )
            .groupBy(schema.leaveEntries.type)
            .orderBy(sql`SUM(${schema.leaveEntries.hoursCredited}) DESC`),
        ])

      const sessionMap = new Map(sessionAgg.map((row) => [row.userId, row]))
      const leaveMap = new Map(leaveAgg.map((row) => [row.userId, row]))

      const employees = orgUsers
        .map((employee) => {
          const sessionStats = sessionMap.get(employee.id)
          const leaveStats = leaveMap.get(employee.id)
          return {
            userId: employee.id,
            name: employee.name,
            email: employee.email,
            role: employee.role,
            totalMinutes: Number(sessionStats?.totalMinutes ?? 0),
            billableMinutes: Number(sessionStats?.billableMinutes ?? 0),
            sessionCount: Number(sessionStats?.sessionCount ?? 0),
            lastWorkedDate: sessionStats?.lastWorkedDate ?? null,
            leaveHours: Number(leaveStats?.leaveHours ?? 0),
            leaveCount: Number(leaveStats?.leaveCount ?? 0),
          }
        })
        .sort((left, right) => right.totalMinutes - left.totalMinutes || left.name.localeCompare(right.name))

      const totals = employees.reduce(
        (acc, employee) => ({
          totalMinutes: acc.totalMinutes + employee.totalMinutes,
          billableMinutes: acc.billableMinutes + employee.billableMinutes,
          sessionCount: acc.sessionCount + employee.sessionCount,
          leaveHours: acc.leaveHours + employee.leaveHours,
          activeEmployees: acc.activeEmployees + (employee.sessionCount > 0 ? 1 : 0),
        }),
        {
          totalMinutes: 0,
          billableMinutes: 0,
          sessionCount: 0,
          leaveHours: 0,
          activeEmployees: 0,
        },
      )

      const dailyTrend = dailyRows.map((row) => ({
        date: row.workDate,
        totalMinutes: Number(row.totalMinutes),
        billableMinutes: Number(row.billableMinutes),
        sessionCount: Number(row.sessionCount),
      }))

      const byCategory = categoryRows.map((row) => {
        const mins = Number(row.totalMinutes)
        return {
          category: row.category,
          totalMinutes: mins,
          sessionCount: Number(row.sessionCount),
          pct: totals.totalMinutes > 0 ? Math.round((mins / totals.totalMinutes) * 1000) / 10 : 0,
        }
      })

      const leaveByType = leaveTypeRows.map((row) => ({
        type: row.type,
        entryCount: Number(row.entryCount),
        totalHours: Number(row.totalHours),
      }))

      return NextResponse.json({
        organization: org ?? null,
        range: { from: fromParam, to: toParam },
        totals,
        employees,
        dailyTrend,
        byCategory,
        leaveByType,
      })
    } catch (err) {
      console.error('[admin/time-summary] load failed:', err)
      return NextResponse.json({ error: 'Unable to load time summary.' }, { status: 500 })
    }
  })
}
