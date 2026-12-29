import { and, asc, desc, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { writeAuditLog } from '@/adapters/audit/logger'
import { requirePermission } from '@/adapters/auth/guards'
import { repoGetUserOrganizationId } from '@/adapters/auth/repository'
import { LeaveTypeSchema } from '@/core/schemas/domain'
import { countLeaveDays, resolveBalanceBucket } from '@/core/utils/leaveBalance'
import { getDb, schema } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'

const ReviewLeaveSchema = z.object({
  action: z.literal('review'),
  leaveId: z.string().min(1),
  status: z.enum(['approved', 'rejected']),
  reason: z.string().max(300).default(''),
})

const AdjustBalanceSchema = z.object({
  action: z.literal('adjust_balance'),
  userId: z.string().min(1),
  leaveType: LeaveTypeSchema,
  deltaDays: z.number().finite().refine((v) => v !== 0, 'Delta must be non-zero'),
  reason: z.string().max(300).default(''),
})

const PatchSchema = z.discriminatedUnion('action', [
  ReviewLeaveSchema,
  AdjustBalanceSchema,
])

async function adjustUserBalanceTx(
  tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0],
  input: {
    organizationId: string
    userId: string
    actorUserId: string
    leaveType: 'pto' | 'sick' | 'holiday' | 'half_day'
    deltaDays: number
    action: 'credit' | 'debit' | 'apply' | 'cancel'
    leaveEntryId: string | null
    reason: string
    allowNegativeCheck: boolean
    now: Date
  },
): Promise<{ ok: true; before: number; after: number } | { ok: false; error: string }> {
  const bucket = resolveBalanceBucket(input.leaveType)
  if (!bucket) {
    return { ok: true, before: 0, after: 0 }
  }

  await tx
    .insert(schema.leaveBalances)
    .values({
      userId: input.userId,
      leaveType: bucket,
      balanceDays: 0,
      updatedAt: input.now,
    })
    .onConflictDoNothing()

  const [locked] = await tx
    .select({ balanceDays: schema.leaveBalances.balanceDays })
    .from(schema.leaveBalances)
    .where(
      and(
        eq(schema.leaveBalances.userId, input.userId),
        eq(schema.leaveBalances.leaveType, bucket),
      ),
    )
    .for('update')

  const before = Number(locked?.balanceDays ?? 0)
  const rawAfter = Math.round((before + input.deltaDays) * 100) / 100

  if (input.allowNegativeCheck && rawAfter < 0) {
    return { ok: false, error: `Insufficient ${bucket.toUpperCase()} balance (${before}d available).` }
  }

  const after = Math.max(0, rawAfter)
  await tx
    .update(schema.leaveBalances)
    .set({ balanceDays: after, updatedAt: input.now })
    .where(
      and(
        eq(schema.leaveBalances.userId, input.userId),
        eq(schema.leaveBalances.leaveType, bucket),
      ),
    )

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      category: 'leave',
      action: `leave.${input.action}`,
      actorUserId: input.actorUserId,
      targetUserId: input.userId,
      entityType: 'leave_entry',
      entityId: input.leaveEntryId,
      summary: input.reason || `Leave ${input.action} (${input.deltaDays}d ${bucket})`,
      metadata: {
        leaveType: bucket,
        deltaDays: input.deltaDays,
        balanceBefore: before,
        balanceAfter: after,
      },
      createdAt: input.now,
    },
    tx,
  )

  return { ok: true, before, after }
}

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const auth = await requirePermission('members:manage')
  if ('error' in auth) return auth.error

  try {
    const organizationId = await repoGetUserOrganizationId(auth.user.id)
    const db = getDb()

    const [leaveRows, userRows, balanceRows] = await Promise.all([
      db
        .select({
          id: schema.leaveEntries.id,
          userId: schema.leaveEntries.userId,
          employeeName: schema.users.name,
          employeeEmail: schema.users.email,
          startDate: schema.leaveEntries.startDate,
          endDate: schema.leaveEntries.endDate,
          type: schema.leaveEntries.type,
          hoursCredited: schema.leaveEntries.hoursCredited,
          status: schema.leaveEntries.status,
          note: schema.leaveEntries.note,
          reviewedAt: schema.leaveEntries.reviewedAt,
        })
        .from(schema.leaveEntries)
        .innerJoin(schema.users, eq(schema.users.id, schema.leaveEntries.userId))
        .where(eq(schema.users.organizationId, organizationId))
        .orderBy(desc(schema.leaveEntries.startDate))
        .limit(200),
      db
        .select({
          id: schema.users.id,
          name: schema.users.name,
          email: schema.users.email,
        })
        .from(schema.users)
        .where(eq(schema.users.organizationId, organizationId))
        .orderBy(asc(schema.users.name)),
      db
        .select({
          userId: schema.leaveBalances.userId,
          leaveType: schema.leaveBalances.leaveType,
          balanceDays: schema.leaveBalances.balanceDays,
        })
        .from(schema.leaveBalances)
        .innerJoin(schema.users, eq(schema.users.id, schema.leaveBalances.userId))
        .where(eq(schema.users.organizationId, organizationId)),
    ])

    const balanceMap = new Map<string, Record<string, number>>()
    for (const balance of balanceRows) {
      const current = balanceMap.get(balance.userId) ?? {}
      current[balance.leaveType] = Number(balance.balanceDays)
      balanceMap.set(balance.userId, current)
    }

    return NextResponse.json({
      leaves: leaveRows.map((row) => ({
        id: row.id,
        userId: row.userId,
        employeeName: row.employeeName,
        employeeEmail: row.employeeEmail,
        startDate: row.startDate,
        endDate: row.endDate,
        type: row.type,
        hoursCredited: Number(row.hoursCredited),
        status: row.status,
        note: row.note,
        reviewedAt: row.reviewedAt ? row.reviewedAt.getTime() : null,
      })),
      employees: userRows.map((employee) => ({
        userId: employee.id,
        name: employee.name,
        email: employee.email,
        balances: balanceMap.get(employee.id) ?? {},
      })),
    })
  } catch (err) {
    console.error('[admin/leaves] load failed:', err)
    return NextResponse.json({ error: 'Unable to load organization leaves.' }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const auth = await requirePermission('members:manage')
  if ('error' in auth) return auth.error

  try {
    const raw: unknown = await request.json()
    const parsed = PatchSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid leave management payload', issues: parsed.error.issues },
        { status: 400 },
      )
    }

    const organizationId = await repoGetUserOrganizationId(auth.user.id)
    const now = new Date()

    const outcome = await getDb().transaction(async (tx) => {
      if (parsed.data.action === 'review') {
        const [entry] = await tx
          .select({
            id: schema.leaveEntries.id,
            userId: schema.leaveEntries.userId,
            startDate: schema.leaveEntries.startDate,
            endDate: schema.leaveEntries.endDate,
            type: schema.leaveEntries.type,
            status: schema.leaveEntries.status,
          })
          .from(schema.leaveEntries)
          .innerJoin(schema.users, eq(schema.users.id, schema.leaveEntries.userId))
          .where(
            and(
              eq(schema.leaveEntries.id, parsed.data.leaveId),
              eq(schema.users.organizationId, organizationId),
            ),
          )
          .for('update')

        if (!entry) return { status: 404 as const, body: { error: 'Leave entry not found.' } }
        if (entry.status === parsed.data.status) {
          return { status: 200 as const, body: { ok: true, status: entry.status } }
        }

        await tx
          .update(schema.leaveEntries)
          .set({
            status: parsed.data.status,
            reviewedByUserId: auth.user.id,
            reviewedAt: now,
            updatedAt: now,
          })
          .where(eq(schema.leaveEntries.id, entry.id))

        const leaveType = entry.type as 'pto' | 'sick' | 'holiday' | 'half_day'
        const days = countLeaveDays(entry.startDate, entry.endDate, leaveType)
        if (leaveType !== 'holiday' && days > 0) {
          const delta =
            parsed.data.status === 'rejected'
              ? days
              : entry.status === 'rejected'
                ? -days
                : 0
          if (delta !== 0) {
            await adjustUserBalanceTx(tx, {
              organizationId,
              userId: entry.userId,
              actorUserId: auth.user.id,
              leaveType,
              deltaDays: delta,
              action: delta > 0 ? 'cancel' : 'apply',
              leaveEntryId: entry.id,
              reason: parsed.data.reason || `Admin marked leave as ${parsed.data.status}`,
              allowNegativeCheck: false,
              now,
            })
          }
        }
        return { status: 200 as const, body: { ok: true, status: parsed.data.status } }
      }

      const [member] = await tx
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(
          and(
            eq(schema.users.id, parsed.data.userId),
            eq(schema.users.organizationId, organizationId),
          ),
        )
        .limit(1)

      if (!member) {
        return {
          status: 404 as const,
          body: { error: 'Employee not found in organization.' },
        }
      }

      const res = await adjustUserBalanceTx(tx, {
        organizationId,
        userId: parsed.data.userId,
        actorUserId: auth.user.id,
        leaveType: parsed.data.leaveType,
        deltaDays: parsed.data.deltaDays,
        action: parsed.data.deltaDays >= 0 ? 'credit' : 'debit',
        leaveEntryId: null,
        reason: parsed.data.reason || 'Admin balance adjustment',
        allowNegativeCheck: true,
        now,
      })
      if (!res.ok) return { status: 409 as const, body: { error: res.error } }
      return {
        status: 200 as const,
        body: { ok: true, balanceBefore: res.before, balanceAfter: res.after },
      }
    })

    return NextResponse.json(outcome.body, { status: outcome.status })
  } catch (err) {
    console.error('[admin/leaves] patch failed:', err)
    return NextResponse.json({ error: 'Unable to update leave record.' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const auth = await requirePermission('members:manage')
  if ('error' in auth) return auth.error

  const leaveId = new URL(request.url).searchParams.get('id')?.trim()
  if (!leaveId) {
    return NextResponse.json({ error: 'Leave id is required.' }, { status: 400 })
  }

  try {
    const organizationId = await repoGetUserOrganizationId(auth.user.id)
    const now = new Date()

    const found = await getDb().transaction(async (tx) => {
      const [entry] = await tx
        .select({
          id: schema.leaveEntries.id,
          userId: schema.leaveEntries.userId,
          startDate: schema.leaveEntries.startDate,
          endDate: schema.leaveEntries.endDate,
          type: schema.leaveEntries.type,
          status: schema.leaveEntries.status,
        })
        .from(schema.leaveEntries)
        .innerJoin(schema.users, eq(schema.users.id, schema.leaveEntries.userId))
        .where(
          and(
            eq(schema.leaveEntries.id, leaveId),
            eq(schema.users.organizationId, organizationId),
          ),
        )
        .for('update')

      if (!entry) return false

      await tx.delete(schema.leaveEntries).where(eq(schema.leaveEntries.id, entry.id))

      const leaveType = entry.type as 'pto' | 'sick' | 'holiday' | 'half_day'
      const days = countLeaveDays(entry.startDate, entry.endDate, leaveType)
      if (leaveType !== 'holiday' && entry.status !== 'rejected' && days > 0) {
        await adjustUserBalanceTx(tx, {
          organizationId,
          userId: entry.userId,
          actorUserId: auth.user.id,
          leaveType,
          deltaDays: days,
          action: 'cancel',
          leaveEntryId: entry.id,
          reason: 'Deleted by admin',
          allowNegativeCheck: false,
          now,
        })
      }
      return true
    })

    if (!found) {
      return NextResponse.json({ error: 'Leave entry not found.' }, { status: 404 })
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[admin/leaves] delete failed:', err)
    return NextResponse.json({ error: 'Unable to delete leave entry.' }, { status: 500 })
  }
}
