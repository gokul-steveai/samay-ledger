import { createHash, randomUUID } from 'node:crypto'
import { and, eq, gte, inArray, lte } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { writeAuditLog } from '@/adapters/audit/logger'
import { requirePermission } from '@/adapters/auth/guards'
import {
  repoFindUserByEmail,
  repoGetUserOrganizationId,
} from '@/adapters/auth/repository'
import { resolveEmailAdapter } from '@/adapters/email/registry'
import { createDefaultSettings } from '@/core/config/defaults'
import { isSuperAdminUser } from '@/core/config/rbac'
import type { LeaveEntry, SettingsProfile, TimeSession } from '@/core/schemas/domain'
import {
  addDays,
  computeWeekSummary,
  formatDuration,
  getWeekStartKey,
} from '@/core/utils/date'
import { getDb, schema } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'
import {
  getOrgShortTimeTemplate,
  renderEmailTemplate,
} from '@/modules/notifications/application'

async function resolveCronScope(
  request: Request,
): Promise<{ ok: true; organizationId: string | null; forceRun: boolean } | { ok: false }> {
  const cronSecret = process.env.CRON_SECRET?.trim()
  const authHeader = request.headers.get('authorization')?.trim()
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return { ok: true, organizationId: null, forceRun: false }
  }

  const auth = await requirePermission('members:manage')
  if ('error' in auth) return { ok: false }

  const stored = await repoFindUserByEmail(auth.user.email)
  const isSuper = isSuperAdminUser({
    email: auth.user.email,
    isRootAdmin: stored?.isRootAdmin,
  })
  if (isSuper) return { ok: true, organizationId: null, forceRun: true }

  const organizationId = await repoGetUserOrganizationId(auth.user.id)
  return { ok: true, organizationId, forceRun: true }
}

function toUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const scope = await resolveCronScope(request)
  if (!scope.ok) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const db = getDb()
    const now = new Date()
    const todayKey = toUtcDateKey(now)
    const todayWeekday = now.getUTCDay()
    const adapter = resolveEmailAdapter()

    const configRows = scope.organizationId
      ? await db
        .select()
        .from(schema.shortTimeAlertConfigs)
        .where(eq(schema.shortTimeAlertConfigs.organizationId, scope.organizationId))
      : await db
        .select()
        .from(schema.shortTimeAlertConfigs)
        .where(eq(schema.shortTimeAlertConfigs.enabled, true))

    let organizationsProcessed = 0
    let emailsSent = 0
    let emailsPreviewed = 0
    let emailsFailed = 0
    let employeesFlagged = 0

    for (const config of configRows) {
      if (!scope.forceRun) {
        if (!config.enabled) continue
        if (!config.scheduleDays.includes(todayWeekday)) continue
      }

      const template = await getOrgShortTimeTemplate(config.organizationId)
      if (!scope.forceRun && !template.enabled) continue

      const [org] = await db
        .select({ id: schema.organizations.id, name: schema.organizations.name })
        .from(schema.organizations)
        .where(eq(schema.organizations.id, config.organizationId))
        .limit(1)
      if (!org) continue

      const [workPolicy, holidayRows, orgUsers] = await Promise.all([
        db
          .select()
          .from(schema.organizationWorkPolicies)
          .where(eq(schema.organizationWorkPolicies.organizationId, org.id))
          .limit(1)
          .then((rows) => rows[0]),
        db
          .select({ holidayDate: schema.organizationHolidays.holidayDate })
          .from(schema.organizationHolidays)
          .where(eq(schema.organizationHolidays.organizationId, org.id)),
        db
          .select({
            id: schema.users.id,
            name: schema.users.name,
            email: schema.users.email,
            role: schema.users.role,
          })
          .from(schema.users)
          .where(eq(schema.users.organizationId, org.id)),
      ])

      const weekStartsOn = (workPolicy?.weekStartsOn === 0 ? 0 : 1) as 0 | 1
      const weekStartKey = getWeekStartKey(todayKey, weekStartsOn)
      const weekEndKey = addDays(weekStartKey, 6)
      const weekRange = `${weekStartKey} to ${weekEndKey}`

      const holidayDates = new Set(holidayRows.map((row) => row.holidayDate))
      const weekHolidayCount = holidayRows.filter(
        (row) => row.holidayDate >= weekStartKey && row.holidayDate <= weekEndKey,
      ).length

      const effectiveSettings: SettingsProfile = {
        ...createDefaultSettings(),
        weekStartsOn,
        weekdayTargets: {
          mon: workPolicy?.monHours ?? 8.5,
          tue: workPolicy?.tueHours ?? 8.5,
          wed: workPolicy?.wedHours ?? 8.5,
          thu: workPolicy?.thuHours ?? 8.5,
          fri: workPolicy?.friHours ?? 8.5,
          sat: workPolicy?.satHours ?? 0,
          sun: workPolicy?.sunHours ?? 0,
        },
      }

      const userIds = orgUsers.map((user) => user.id)
      if (userIds.length === 0) continue

      const [sessionRows, leaveRows] = await Promise.all([
        db
          .select()
          .from(schema.timeSessions)
          .where(
            and(
              inArray(schema.timeSessions.userId, userIds),
              gte(schema.timeSessions.workDate, weekStartKey),
              lte(schema.timeSessions.workDate, weekEndKey),
            ),
          ),
        db
          .select()
          .from(schema.leaveEntries)
          .where(
            and(
              inArray(schema.leaveEntries.userId, userIds),
              lte(schema.leaveEntries.startDate, weekEndKey),
              gte(schema.leaveEntries.endDate, weekStartKey),
            ),
          ),
      ])

      const sessionsByUser = new Map<string, TimeSession[]>()
      for (const row of sessionRows) {
        const list = sessionsByUser.get(row.userId) ?? []
        list.push({
          id: row.id,
          dateKey: row.workDate,
          startAt: row.startAt.getTime(),
          endAt: row.endAt ? row.endAt.getTime() : null,
          durationMinutes: Number(row.durationMinutes),
          title: row.title,
          category: row.category,
          tags: row.tags,
          source: row.source as TimeSession['source'],
          billable: row.billable,
          notes: row.notes,
          updatedAt: row.updatedAt.getTime(),
        })
        sessionsByUser.set(row.userId, list)
      }

      const leavesByUser = new Map<string, LeaveEntry[]>()
      for (const row of leaveRows) {
        if (row.status === 'rejected' || row.type === 'holiday') continue
        const list = leavesByUser.get(row.userId) ?? []
        list.push({
          id: row.id,
          startDateKey: row.startDate,
          endDateKey: row.endDate,
          type: row.type as LeaveEntry['type'],
          hoursCredited: Number(row.hoursCredited),
          note: row.note,
          updatedAt: row.updatedAt.getTime(),
        })
        leavesByUser.set(row.userId, list)
      }

      const adminEmails = orgUsers
        .filter((user) => user.role === 'admin' || user.role === 'owner')
        .map((user) => user.email)

      for (const employee of orgUsers) {
        const summary = computeWeekSummary(
          weekStartKey,
          sessionsByUser.get(employee.id) ?? [],
          leavesByUser.get(employee.id) ?? [],
          effectiveSettings,
          todayKey,
          now.getTime(),
          holidayDates,
        )

        const shortfallMinutes = summary.totalEffectiveTargetMinutes - summary.totalLoggedMinutes
        if (shortfallMinutes < config.minShortfallMinutes) continue
        employeesFlagged += 1

        const rendered = renderEmailTemplate(template, {
          employeeName: employee.name,
          organizationName: org.name,
          weekRange,
          loggedHours: formatDuration(summary.totalLoggedMinutes),
          targetHours: formatDuration(summary.totalEffectiveTargetMinutes),
          shortfallHours: formatDuration(shortfallMinutes),
          holidayCount: String(weekHolidayCount),
        })

        const recipients = new Set<string>()
        if (config.notifyEmployee) recipients.add(employee.email)
        if (config.notifyAdmin) {
          for (const adminEmail of adminEmails) recipients.add(adminEmail)
        }

        for (const recipient of recipients) {
          const result = await adapter.send({
            to: recipient,
            subject: rendered.subject,
            html: rendered.html,
          })

          if (result.status === 'sent') emailsSent += 1
          else if (result.status === 'preview') emailsPreviewed += 1
          else emailsFailed += 1

          const summaryHash = createHash('sha256')
            .update(`${org.id}:${employee.id}:${weekStartKey}:${shortfallMinutes}`)
            .digest('hex')
            .slice(0, 16)

          await db.insert(schema.digestLogs).values({
            id: randomUUID(),
            userId: employee.id,
            period: 'short_time_alert',
            recipient,
            subject: rendered.subject,
            sentAt: now,
            status: result.status,
            summaryHash,
          })
        }
      }

      await db
        .update(schema.shortTimeAlertConfigs)
        .set({ lastRunAt: now, updatedAt: now })
        .where(eq(schema.shortTimeAlertConfigs.organizationId, org.id))

      await writeAuditLog({
        organizationId: org.id,
        category: 'email',
        action: 'short_time_alert.executed',
        actorUserId: null,
        entityType: 'short_time_alert_config',
        entityId: org.id,
        summary: `Short-time alert run: ${employeesFlagged} flagged, ${emailsSent} sent, ${emailsPreviewed} previewed`,
        metadata: {
          weekRange,
          employeesFlagged,
          emailsSent,
          emailsPreviewed,
          emailsFailed,
        },
        createdAt: now,
      })

      organizationsProcessed += 1
    }

    return NextResponse.json({
      ok: true,
      organizationsProcessed,
      employeesFlagged,
      emailsSent,
      emailsPreviewed,
      emailsFailed,
      executedAt: now.toISOString(),
    })
  } catch (error) {
    console.error('[cron/short-time-alert] failed:', error)
    return NextResponse.json(
      { error: 'Unable to run short-time alert job.' },
      { status: 500 },
    )
  }
}

export async function GET(request: Request) {
  return POST(request)
}
