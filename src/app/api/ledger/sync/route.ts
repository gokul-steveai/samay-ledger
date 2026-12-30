import { randomUUID } from 'node:crypto'
import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { writeAuditLog } from '@/adapters/audit/logger'
import { getSessionUser } from '@/adapters/auth/guards'
import { findUserOrganizationId } from '@/adapters/auth/repository'
import { hasPermission } from '@/core/config/rbac'
import { LedgerBackupSchema, type LeaveType } from '@/core/schemas/domain'
import { getWeekdayIndex } from '@/core/utils/date'
import {
  countLeaveDays,
  DEFAULT_LEAVE_BALANCES,
  resolveBalanceBucket,
} from '@/core/utils/leaveBalance'
import { getDb, schema } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'

function isZeroTargetWeekday(
  dateKey: string,
  workPolicy: typeof schema.organizationWorkPolicies.$inferSelect | undefined,
): boolean {
  if (!workPolicy) return false
  const weekday = getWeekdayIndex(dateKey)
  const map = [
    workPolicy.sunHours,
    workPolicy.monHours,
    workPolicy.tueHours,
    workPolicy.wedHours,
    workPolicy.thuHours,
    workPolicy.friHours,
    workPolicy.satHours,
  ]
  return Number(map[weekday] ?? 0) === 0
}

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const user = await getSessionUser()
  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  try {
    const db = getDb()
    const organizationId = user.activeOrgId ?? (await findUserOrganizationId(user.id))
    const canViewAuditLogs = hasPermission(user.role, 'members:manage')
    const [
      sessionRows,
      leaveRows,
      balanceRows,
      auditRows,
      digestRows,
      [settingsRow],
      holidayRows,
      [workPolicyRow],
    ] = await Promise.all([
      db
        .select()
        .from(schema.timeSessions)
        .where(
          and(
            eq(schema.timeSessions.organizationId, organizationId),
            eq(schema.timeSessions.userId, user.id),
          ),
        )
        .orderBy(desc(schema.timeSessions.startAt)),
      db
        .select()
        .from(schema.leaveEntries)
        .where(
          and(
            eq(schema.leaveEntries.organizationId, organizationId),
            eq(schema.leaveEntries.userId, user.id),
          ),
        )
        .orderBy(desc(schema.leaveEntries.startDate)),
      db
        .select()
        .from(schema.leaveBalances)
        .where(
          and(
            eq(schema.leaveBalances.organizationId, organizationId),
            eq(schema.leaveBalances.userId, user.id),
          ),
        ),
      canViewAuditLogs
        ? db
            .select()
            .from(schema.leaveAuditLogs)
            .where(
              and(
                eq(schema.leaveAuditLogs.organizationId, organizationId),
                eq(schema.leaveAuditLogs.userId, user.id),
              ),
            )
            .orderBy(desc(schema.leaveAuditLogs.createdAt))
            .limit(200)
        : Promise.resolve([]),
      db
        .select()
        .from(schema.digestLogs)
        .where(
          and(
            eq(schema.digestLogs.organizationId, organizationId),
            eq(schema.digestLogs.userId, user.id),
          ),
        )
        .orderBy(desc(schema.digestLogs.sentAt))
        .limit(100),
      db
        .select({ profile: schema.userSettings.profile })
        .from(schema.userSettings)
        .where(eq(schema.userSettings.userId, user.id))
        .limit(1),
      db
        .select({
          id: schema.organizationHolidays.id,
          holidayDate: schema.organizationHolidays.holidayDate,
          name: schema.organizationHolidays.name,
        })
        .from(schema.organizationHolidays)
        .where(eq(schema.organizationHolidays.organizationId, organizationId))
        .orderBy(asc(schema.organizationHolidays.holidayDate)),
      db
        .select()
        .from(schema.organizationWorkPolicies)
        .where(eq(schema.organizationWorkPolicies.organizationId, organizationId))
        .limit(1),
    ])

    const leaveBalances = { ...DEFAULT_LEAVE_BALANCES }
    for (const row of balanceRows) {
      const key = row.leaveType as LeaveType
      if (key in leaveBalances) {
        leaveBalances[key] = Number(row.balanceDays)
      }
    }

    return NextResponse.json({
      sessions: sessionRows.map((row) => ({
        id: row.id,
        dateKey: row.workDate,
        startAt: row.startAt.getTime(),
        endAt: row.endAt ? row.endAt.getTime() : null,
        durationMinutes: Number(row.durationMinutes),
        title: row.title,
        category: row.category,
        tags: Array.isArray(row.tags) ? row.tags : [],
        source: row.source,
        billable: row.billable,
        notes: row.notes,
        updatedAt: row.updatedAt.getTime(),
      })),
      leaves: leaveRows.map((row) => ({
        id: row.id,
        startDateKey: row.startDate,
        endDateKey: row.endDate,
        type: row.type,
        hoursCredited: Number(row.hoursCredited),
        note: row.note,
        updatedAt: row.updatedAt.getTime(),
      })),
      leaveBalances,
      leaveAuditLogs: auditRows.map((row) => ({
        id: row.id,
        leaveType: row.leaveType,
        action: row.action,
        deltaDays: Number(row.deltaDays),
        balanceBefore: Number(row.balanceBefore),
        balanceAfter: Number(row.balanceAfter),
        leaveEntryId: row.leaveEntryId ?? null,
        reason: row.reason,
        createdAt: row.createdAt.getTime(),
      })),
      digestLogs: digestRows.map((row) => ({
        id: row.id,
        period: row.period === 'short_time_alert' ? 'short_time' : row.period,
        recipient: row.recipient,
        subject: row.subject,
        sentAt: row.sentAt.getTime(),
        status: row.status,
        summaryHash: row.summaryHash,
      })),
      holidays: holidayRows.map((row) => ({
        id: row.id,
        holidayDate: row.holidayDate,
        name: row.name,
      })),
      workPolicy: workPolicyRow
        ? {
          timezone: workPolicyRow.timezone,
          weekStartsOn: workPolicyRow.weekStartsOn === 0 ? (0 as const) : (1 as const),
          weekdayTargets: {
            mon: Number(workPolicyRow.monHours),
            tue: Number(workPolicyRow.tueHours),
            wed: Number(workPolicyRow.wedHours),
            thu: Number(workPolicyRow.thuHours),
            fri: Number(workPolicyRow.friHours),
            sat: Number(workPolicyRow.satHours),
            sun: Number(workPolicyRow.sunHours),
          },
        }
        : null,
      settings: settingsRow?.profile ?? null,
    })
  } catch (err) {
    console.error('[ledger/sync] load failed:', err)
    return NextResponse.json({ error: 'Unable to load ledger data.' }, { status: 500 })
  }
}

class SyncHttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: Record<string, unknown>,
  ) {
    super(String(body.error ?? 'Sync aborted'))
  }
}

export async function PUT(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const user = await getSessionUser()
  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  const canWriteSessions = hasPermission(user.role, 'sessions:write')
  const canWriteLeave = hasPermission(user.role, 'leave:write')
  const isAdmin = hasPermission(user.role, 'members:manage')

  if (!canWriteSessions && !canWriteLeave) {
    return NextResponse.json(
      { error: `Role "${user.role}" has read-only access.` },
      { status: 403 },
    )
  }

  try {
    const raw: unknown = await request.json()
    const parsed = LedgerBackupSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid ledger payload', issues: parsed.error.issues },
        { status: 400 },
      )
    }

    const organizationId = user.activeOrgId ?? (await findUserOrganizationId(user.id))
    const now = new Date()

    const outcome = await getDb().transaction(async (tx) => {
      const [holidayRows, [workPolicy]] = await Promise.all([
        tx
          .select({ holidayDate: schema.organizationHolidays.holidayDate })
          .from(schema.organizationHolidays)
          .where(eq(schema.organizationHolidays.organizationId, organizationId)),
        tx
          .select()
          .from(schema.organizationWorkPolicies)
          .where(eq(schema.organizationWorkPolicies.organizationId, organizationId))
          .limit(1),
      ])
      const holidaySet = new Set(holidayRows.map((row) => row.holidayDate))

      // 1. Validate & diff time_sessions (ownership + org holiday/off-day check)
      if (canWriteSessions) {
        const incomingSessionIds = parsed.data.sessions.map((session) => session.id)
        if (incomingSessionIds.length > 0) {
          const conflicting = await tx
            .select({ id: schema.timeSessions.id, userId: schema.timeSessions.userId })
            .from(schema.timeSessions)
            .where(
              and(
                inArray(schema.timeSessions.id, incomingSessionIds),
                ne(schema.timeSessions.userId, user.id),
              ),
            )
            .limit(1)
          if (conflicting.length > 0) {
            throw new SyncHttpError(403, { error: 'Forbidden: conflicting session identifier.' })
          }
        }

        const existingSessions = await tx
          .select({
            id: schema.timeSessions.id,
            workDate: schema.timeSessions.workDate,
          })
          .from(schema.timeSessions)
          .where(
            and(
              eq(schema.timeSessions.organizationId, organizationId),
              eq(schema.timeSessions.userId, user.id),
            ),
          )
        const existingSessionIds = new Set(existingSessions.map((row) => row.id))

        if (!isAdmin) {
          for (const session of parsed.data.sessions) {
            if (existingSessionIds.has(session.id)) continue
            if (holidaySet.has(session.dateKey) || isZeroTargetWeekday(session.dateKey, workPolicy)) {
              throw new SyncHttpError(403, {
                error: `Only an Admin can log time on an organization holiday or off day (${session.dateKey}).`,
              })
            }
          }
        }

        const incomingSessionIdSet = new Set(incomingSessionIds)
        const sessionIdsToDelete = existingSessions
          .map((row) => row.id)
          .filter((id) => !incomingSessionIdSet.has(id))

        if (sessionIdsToDelete.length > 0) {
          await tx
            .delete(schema.timeSessions)
            .where(
              and(
                eq(schema.timeSessions.organizationId, organizationId),
                eq(schema.timeSessions.userId, user.id),
                inArray(schema.timeSessions.id, sessionIdsToDelete),
              ),
            )
        }

        for (const session of parsed.data.sessions) {
          await tx
            .insert(schema.timeSessions)
            .values({
              id: session.id,
              organizationId,
              userId: user.id,
              workDate: session.dateKey,
              startAt: new Date(session.startAt),
              endAt: session.endAt === null ? null : new Date(session.endAt),
              durationMinutes: session.durationMinutes,
              title: session.title,
              category: session.category,
              tags: session.tags,
              source: session.source,
              billable: session.billable,
              notes: session.notes,
              updatedAt: new Date(session.updatedAt),
            })
            .onConflictDoUpdate({
              target: schema.timeSessions.id,
              set: {
                workDate: session.dateKey,
                startAt: new Date(session.startAt),
                endAt: session.endAt === null ? null : new Date(session.endAt),
                durationMinutes: session.durationMinutes,
                title: session.title,
                category: session.category,
                tags: session.tags,
                source: session.source,
                billable: session.billable,
                notes: session.notes,
                updatedAt: new Date(session.updatedAt),
              },
            })
        }
      }

      // 2. Validate & diff leave_entries (preserve admin review status, never trust client balances)
      if (canWriteLeave) {
        const incomingLeaves = parsed.data.leaves.filter((leave) => leave.type !== 'holiday')

        const incomingHolidayIds = parsed.data.leaves
          .filter((leave) => leave.type === 'holiday')
          .map((leave) => leave.id)
        if (!isAdmin && incomingHolidayIds.length > 0) {
          const existingHolidayRows = await tx
            .select({ id: schema.leaveEntries.id })
            .from(schema.leaveEntries)
            .where(
              and(
                eq(schema.leaveEntries.userId, user.id),
                eq(schema.leaveEntries.type, 'holiday'),
                inArray(schema.leaveEntries.id, incomingHolidayIds),
              ),
            )
          const existingHolidayIdSet = new Set(existingHolidayRows.map((row) => row.id))
          const hasNewHoliday = incomingHolidayIds.some((id) => !existingHolidayIdSet.has(id))
          if (hasNewHoliday) {
            throw new SyncHttpError(403, {
              error: 'Only an Admin can create or modify organization holidays from the Admin panel.',
            })
          }
        }

        for (let index = 0; index < incomingLeaves.length; index++) {
          const current = incomingLeaves[index]!
          if (current.endDateKey < current.startDateKey) {
            throw new SyncHttpError(400, {
              error: 'Leave end date must be on or after start date.',
            })
          }
          for (let otherIndex = index + 1; otherIndex < incomingLeaves.length; otherIndex++) {
            const other = incomingLeaves[otherIndex]!
            if (
              current.startDateKey <= other.endDateKey &&
              current.endDateKey >= other.startDateKey
            ) {
              throw new SyncHttpError(409, {
                error: `Overlapping leave entries (${current.startDateKey} to ${current.endDateKey}).`,
              })
            }
          }
        }

        const incomingLeaveIds = incomingLeaves.map((leave) => leave.id)
        if (incomingLeaveIds.length > 0) {
          const conflictingLeaves = await tx
            .select({ id: schema.leaveEntries.id })
            .from(schema.leaveEntries)
            .where(
              and(
                inArray(schema.leaveEntries.id, incomingLeaveIds),
                ne(schema.leaveEntries.userId, user.id),
              ),
            )
            .limit(1)
          if (conflictingLeaves.length > 0) {
            throw new SyncHttpError(403, {
              error: 'Forbidden: conflicting leave identifier.',
            })
          }
        }

        const existingLeaves = await tx
          .select()
          .from(schema.leaveEntries)
          .where(
            and(
              eq(schema.leaveEntries.organizationId, organizationId),
              eq(schema.leaveEntries.userId, user.id),
              ne(schema.leaveEntries.type, 'holiday'),
            ),
          )
        const existingMap = new Map(existingLeaves.map((row) => [row.id, row]))
        const incomingIdSet = new Set(incomingLeaveIds)

        // Delete removed leaves & refund balance for non-rejected entries
        for (const removed of existingLeaves) {
          if (incomingIdSet.has(removed.id)) continue
          await tx
            .delete(schema.leaveEntries)
            .where(
              and(
                eq(schema.leaveEntries.id, removed.id),
                eq(schema.leaveEntries.userId, user.id),
              ),
            )

          const leaveType = removed.type as LeaveType
          const bucket = resolveBalanceBucket(leaveType)
          if (bucket && removed.status !== 'rejected') {
            const refundDays = countLeaveDays(removed.startDate, removed.endDate, leaveType)
            if (refundDays > 0) {
              await tx
                .insert(schema.leaveBalances)
                .values({
                  organizationId,
                  userId: user.id,
                  leaveType: bucket,
                  balanceDays: DEFAULT_LEAVE_BALANCES[bucket],
                  updatedAt: now,
                })
                .onConflictDoNothing()
              const [locked] = await tx
                .select({ balanceDays: schema.leaveBalances.balanceDays })
                .from(schema.leaveBalances)
                .where(
                  and(
                    eq(schema.leaveBalances.organizationId, organizationId),
                    eq(schema.leaveBalances.userId, user.id),
                    eq(schema.leaveBalances.leaveType, bucket),
                  ),
                )
                .for('update')
              const before = Number(locked?.balanceDays ?? 0)
              const after = Math.round((before + refundDays) * 100) / 100
              await tx
                .update(schema.leaveBalances)
                .set({ balanceDays: after, updatedAt: now })
                .where(
                  and(
                    eq(schema.leaveBalances.organizationId, organizationId),
                    eq(schema.leaveBalances.userId, user.id),
                    eq(schema.leaveBalances.leaveType, bucket),
                  ),
                )
              const reason = `Cancelled ${refundDays}d ${leaveType.replace('_', ' ')}`
              await tx.insert(schema.leaveAuditLogs).values({
                id: randomUUID(),
                organizationId,
                userId: user.id,
                actorUserId: user.id,
                leaveType: bucket,
                action: 'cancel',
                deltaDays: refundDays,
                balanceBefore: before,
                balanceAfter: after,
                leaveEntryId: removed.id,
                reason,
                createdAt: now,
              })
              await writeAuditLog(
                {
                  organizationId,
                  category: 'leave',
                  action: 'leave.cancel',
                  actorUserId: user.id,
                  targetUserId: user.id,
                  entityType: 'leave_entry',
                  entityId: removed.id,
                  summary: reason,
                  metadata: { leaveType: bucket, deltaDays: refundDays, balanceBefore: before, balanceAfter: after },
                  createdAt: now,
                },
                tx,
              )
            }
          }
        }

        // Insert new leaves (with server-side balance check/deduction) or update existing preserving review status
        for (const leave of incomingLeaves) {
          const existing = existingMap.get(leave.id)
          if (existing) {
            const chargedFieldChanged =
              existing.startDate !== leave.startDateKey ||
              existing.endDate !== leave.endDateKey ||
              existing.type !== leave.type
            if (chargedFieldChanged && existing.status !== 'rejected') {
              throw new SyncHttpError(409, {
                error: 'Cannot modify dates or type of an existing leave. Cancel and re-apply instead.',
              })
            }
            await tx
              .update(schema.leaveEntries)
              .set({
                hoursCredited: leave.hoursCredited,
                note: leave.note,
                updatedAt: new Date(leave.updatedAt),
              })
              .where(
                and(
                  eq(schema.leaveEntries.id, leave.id),
                  eq(schema.leaveEntries.userId, user.id),
                ),
              )
            continue
          }

          const bucket = resolveBalanceBucket(leave.type)
          const days = countLeaveDays(leave.startDateKey, leave.endDateKey, leave.type)
          if (bucket && days > 0) {
            await tx
              .insert(schema.leaveBalances)
              .values({
                organizationId,
                userId: user.id,
                leaveType: bucket,
                balanceDays: DEFAULT_LEAVE_BALANCES[bucket],
                updatedAt: now,
              })
              .onConflictDoNothing()
            const [locked] = await tx
              .select({ balanceDays: schema.leaveBalances.balanceDays })
              .from(schema.leaveBalances)
              .where(
                and(
                  eq(schema.leaveBalances.organizationId, organizationId),
                  eq(schema.leaveBalances.userId, user.id),
                  eq(schema.leaveBalances.leaveType, bucket),
                ),
              )
              .for('update')
            const before = Number(locked?.balanceDays ?? DEFAULT_LEAVE_BALANCES[bucket])
            const after = Math.round((before - days) * 100) / 100
            if (after < 0) {
              throw new SyncHttpError(409, {
                error: `Insufficient ${bucket.toUpperCase()} balance (${before}d available, ${days}d requested).`,
              })
            }
            await tx
              .update(schema.leaveBalances)
              .set({ balanceDays: after, updatedAt: now })
              .where(
                and(
                  eq(schema.leaveBalances.organizationId, organizationId),
                  eq(schema.leaveBalances.userId, user.id),
                  eq(schema.leaveBalances.leaveType, bucket),
                ),
              )
            const reason =
              leave.note.trim() || `Applied ${days}d ${leave.type.replace('_', ' ')}`
            await tx.insert(schema.leaveAuditLogs).values({
              id: randomUUID(),
              organizationId,
              userId: user.id,
              actorUserId: user.id,
              leaveType: bucket,
              action: 'apply',
              deltaDays: -days,
              balanceBefore: before,
              balanceAfter: after,
              leaveEntryId: leave.id,
              reason,
              createdAt: now,
            })
            await writeAuditLog(
              {
                organizationId,
                category: 'leave',
                action: 'leave.apply',
                actorUserId: user.id,
                targetUserId: user.id,
                entityType: 'leave_entry',
                entityId: leave.id,
                summary: reason,
                metadata: { leaveType: bucket, deltaDays: -days, balanceBefore: before, balanceAfter: after },
                createdAt: now,
              },
              tx,
            )
          }

          await tx.insert(schema.leaveEntries).values({
            id: leave.id,
            organizationId,
            userId: user.id,
            startDate: leave.startDateKey,
            endDate: leave.endDateKey,
            type: leave.type,
            hoursCredited: leave.hoursCredited,
            status: 'approved',
            note: leave.note,
            updatedAt: new Date(leave.updatedAt),
          })
        }
      }

      // 3. Persist personal UI preferences (never touches server-managed balances/digests)
      await tx
        .insert(schema.userSettings)
        .values({
          userId: user.id,
          profile: parsed.data.settings as Record<string, unknown>,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: schema.userSettings.userId,
          set: {
            profile: parsed.data.settings as Record<string, unknown>,
            updatedAt: now,
          },
        })

      return {
        status: 200 as const,
        body: {
          ok: true,
          sessions: parsed.data.sessions.length,
          leaves: parsed.data.leaves.length,
        },
      }
    })

    return NextResponse.json(outcome.body, { status: outcome.status })
  } catch (err) {
    if (err instanceof SyncHttpError) {
      return NextResponse.json(err.body, { status: err.status })
    }
    console.error('[ledger/sync] sync failed:', err)
    return NextResponse.json({ error: 'Unable to sync ledger' }, { status: 500 })
  }
}
