import { desc, eq } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { AUTH_COOKIE_NAME, verifySessionToken } from '@/adapters/auth/session'
import { LedgerBackupSchema, type LeaveType } from '@/core/schemas/domain'
import { DEFAULT_LEAVE_BALANCES } from '@/core/utils/leaveBalance'
import { getDb, schema } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const store = await cookies()
  const user = verifySessionToken(store.get(AUTH_COOKIE_NAME)?.value)
  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  try {
    const db = getDb()
    const [sessionRows, leaveRows, balanceRows, auditRows, digestRows, [settingsRow]] =
      await Promise.all([
        db
          .select()
          .from(schema.timeSessions)
          .where(eq(schema.timeSessions.userId, user.id))
          .orderBy(desc(schema.timeSessions.startAt)),
        db
          .select()
          .from(schema.leaveEntries)
          .where(eq(schema.leaveEntries.userId, user.id))
          .orderBy(desc(schema.leaveEntries.startDate)),
        db
          .select()
          .from(schema.leaveBalances)
          .where(eq(schema.leaveBalances.userId, user.id)),
        db
          .select()
          .from(schema.leaveAuditLogs)
          .where(eq(schema.leaveAuditLogs.userId, user.id))
          .orderBy(desc(schema.leaveAuditLogs.createdAt))
          .limit(200),
        db
          .select()
          .from(schema.digestLogs)
          .where(eq(schema.digestLogs.userId, user.id))
          .orderBy(desc(schema.digestLogs.sentAt))
          .limit(100),
        db
          .select({ profile: schema.userSettings.profile })
          .from(schema.userSettings)
          .where(eq(schema.userSettings.userId, user.id))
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
        period: row.period,
        recipient: row.recipient,
        subject: row.subject,
        sentAt: row.sentAt.getTime(),
        status: row.status,
        summaryHash: row.summaryHash,
      })),
      settings: settingsRow?.profile ?? null,
    })
  } catch (err) {
    console.error('[ledger/sync] load failed:', err)
    return NextResponse.json({ error: 'Unable to load ledger data.' }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const store = await cookies()
  const user = verifySessionToken(store.get(AUTH_COOKIE_NAME)?.value)
  if (!user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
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

    const now = new Date()
    await getDb().transaction(async (tx) => {
      await tx.delete(schema.timeSessions).where(eq(schema.timeSessions.userId, user.id))
      await tx.delete(schema.leaveEntries).where(eq(schema.leaveEntries.userId, user.id))
      await tx.delete(schema.digestLogs).where(eq(schema.digestLogs.userId, user.id))

      if (parsed.data.sessions.length > 0) {
        await tx.insert(schema.timeSessions).values(
          parsed.data.sessions.map((session) => ({
            id: session.id,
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
          })),
        )
      }

      if (parsed.data.leaves.length > 0) {
        await tx.insert(schema.leaveEntries).values(
          parsed.data.leaves.map((leave) => ({
            id: leave.id,
            userId: user.id,
            startDate: leave.startDateKey,
            endDate: leave.endDateKey,
            type: leave.type,
            hoursCredited: leave.hoursCredited,
            note: leave.note,
            updatedAt: new Date(leave.updatedAt),
          })),
        )
      }

      if (parsed.data.leaveBalances) {
        const entries = Object.entries(parsed.data.leaveBalances) as Array<
          [LeaveType, number]
        >
        for (const [leaveType, balanceDays] of entries) {
          await tx
            .insert(schema.leaveBalances)
            .values({ userId: user.id, leaveType, balanceDays, updatedAt: now })
            .onConflictDoUpdate({
              target: [schema.leaveBalances.userId, schema.leaveBalances.leaveType],
              set: { balanceDays, updatedAt: now },
            })
        }
      }

      if (parsed.data.leaveAuditLogs && parsed.data.leaveAuditLogs.length > 0) {
        await tx
          .insert(schema.leaveAuditLogs)
          .values(
            parsed.data.leaveAuditLogs.map((log) => ({
              id: log.id,
              userId: user.id,
              actorUserId: user.id,
              leaveType: log.leaveType,
              action: log.action,
              deltaDays: log.deltaDays,
              balanceBefore: log.balanceBefore,
              balanceAfter: log.balanceAfter,
              leaveEntryId: log.leaveEntryId ?? null,
              reason: log.reason ?? '',
              createdAt: new Date(log.createdAt),
            })),
          )
          .onConflictDoNothing()
      }

      if (parsed.data.digestLogs.length > 0) {
        await tx.insert(schema.digestLogs).values(
          parsed.data.digestLogs.map((digest) => ({
            id: digest.id,
            userId: user.id,
            period: digest.period,
            recipient: digest.recipient,
            subject: digest.subject,
            sentAt: new Date(digest.sentAt),
            status: digest.status,
            summaryHash: digest.summaryHash,
          })),
        )
      }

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
    })

    return NextResponse.json({
      ok: true,
      sessions: parsed.data.sessions.length,
      leaves: parsed.data.leaves.length,
    })
  } catch (err) {
    console.error('[ledger/sync] sync failed:', err)
    return NextResponse.json({ error: 'Unable to sync ledger' }, { status: 500 })
  }
}
