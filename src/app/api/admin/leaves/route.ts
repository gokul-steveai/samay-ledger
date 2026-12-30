import { randomUUID } from 'node:crypto'
import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { writeAuditLog } from '@/adapters/audit/logger'
import { LeaveTypeSchema } from '@/core/schemas/domain'
import { countLeaveDays, resolveBalanceBucket } from '@/core/utils/leaveBalance'
import { getDb, schema } from '@/db'
import { withTenantRoute, withTenantTransaction } from '@/lib/tenantContext'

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
  deltaDays: z.number().refine((value) => value !== 0, 'Delta must be non-zero'),
  reason: z.string().max(300).default(''),
})

const BulkAdjustBalanceSchema = z.object({
  action: z.literal('bulk_adjust_balance'),
  applyToAll: z.boolean().default(false),
  userIds: z.array(z.string().min(1)).max(500).default([]),
  leaveType: z.enum(['pto', 'sick']),
  deltaDays: z.number().refine((value) => value !== 0, 'Delta must be non-zero'),
  reason: z.string().max(300).default(''),
})

const PatchSchema = z.discriminatedUnion('action', [
  ReviewLeaveSchema,
  AdjustBalanceSchema,
  BulkAdjustBalanceSchema,
])

class TransactionHttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: Record<string, unknown>,
  ) {
    super(String(body.error ?? 'Transaction aborted'))
  }
}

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
      organizationId: input.organizationId,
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
        eq(schema.leaveBalances.organizationId, input.organizationId),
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
        eq(schema.leaveBalances.organizationId, input.organizationId),
        eq(schema.leaveBalances.userId, input.userId),
        eq(schema.leaveBalances.leaveType, bucket),
      ),
    )

  const reason = input.reason || `Leave ${input.action} (${input.deltaDays}d ${bucket})`
  await tx.insert(schema.leaveAuditLogs).values({
    id: randomUUID(),
    organizationId: input.organizationId,
    userId: input.userId,
    actorUserId: input.actorUserId,
    leaveType: bucket,
    action: input.action,
    deltaDays: input.deltaDays,
    balanceBefore: before,
    balanceAfter: after,
    leaveEntryId: input.leaveEntryId,
    reason,
    createdAt: input.now,
  })

  await writeAuditLog(
    {
      organizationId: input.organizationId,
      category: 'leave',
      action: `leave.${input.action}`,
      actorUserId: input.actorUserId,
      targetUserId: input.userId,
      entityType: 'leave_entry',
      entityId: input.leaveEntryId,
      summary: reason,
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
  return withTenantRoute('members:manage', async (context) => {
    try {
      const organizationId = context.organizationId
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
          .where(
            and(
              eq(schema.leaveEntries.organizationId, organizationId),
              ne(schema.leaveEntries.type, 'holiday'),
            ),
          )
          .orderBy(desc(schema.leaveEntries.startDate))
          .limit(200),
        db
          .select({
            id: schema.users.id,
            name: schema.users.name,
            email: schema.users.email,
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
            userId: schema.leaveBalances.userId,
            leaveType: schema.leaveBalances.leaveType,
            balanceDays: schema.leaveBalances.balanceDays,
          })
          .from(schema.leaveBalances)
          .innerJoin(schema.users, eq(schema.users.id, schema.leaveBalances.userId))
          .where(eq(schema.leaveBalances.organizationId, organizationId)),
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
    } catch (error) {
      console.error('[admin/leaves] load failed:', error)
      return NextResponse.json({ error: 'Unable to load organization leaves.' }, { status: 500 })
    }
  })
}

export async function PATCH(request: Request) {
  return withTenantRoute('members:manage', async (context) => {
    try {
      const raw: unknown = await request.json()
      const parsed = PatchSchema.safeParse(raw)
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'Invalid leave management payload', issues: parsed.error.issues },
          { status: 400 },
        )
      }

      const organizationId = context.organizationId
      const now = new Date()

      const outcome = await withTenantTransaction(async (tx) => {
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
                eq(schema.leaveEntries.organizationId, organizationId),
              ),
            )
            .for('update')

          if (!entry) {
            throw new TransactionHttpError(404, { error: 'Leave entry not found.' })
          }
          if (entry.status === parsed.data.status) {
            return { status: 200 as const, body: { ok: true, status: entry.status } }
          }

          await tx
            .update(schema.leaveEntries)
            .set({
              status: parsed.data.status,
              reviewedByUserId: context.userId,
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
                actorUserId: context.userId,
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

        if (parsed.data.action === 'bulk_adjust_balance') {
          const targetUsers = parsed.data.applyToAll
            ? await tx
              .select({ id: schema.organizationMemberships.userId })
              .from(schema.organizationMemberships)
              .where(
                and(
                  eq(schema.organizationMemberships.organizationId, organizationId),
                  eq(schema.organizationMemberships.status, 'active'),
                ),
              )
            : parsed.data.userIds.length > 0
              ? await tx
                .select({ id: schema.organizationMemberships.userId })
                .from(schema.organizationMemberships)
                .where(
                  and(
                    eq(schema.organizationMemberships.organizationId, organizationId),
                    eq(schema.organizationMemberships.status, 'active'),
                    inArray(schema.organizationMemberships.userId, parsed.data.userIds),
                  ),
                )
              : []

          if (targetUsers.length === 0) {
            throw new TransactionHttpError(400, {
              error: 'Select at least one employee in this organization.',
            })
          }

          let updatedCount = 0
          for (const employee of targetUsers) {
            const result = await adjustUserBalanceTx(tx, {
              organizationId,
              userId: employee.id,
              actorUserId: context.userId,
              leaveType: parsed.data.leaveType,
              deltaDays: parsed.data.deltaDays,
              action: parsed.data.deltaDays >= 0 ? 'credit' : 'debit',
              leaveEntryId: null,
              reason: parsed.data.reason || 'Admin bulk leave adjustment',
              allowNegativeCheck: true,
              now,
            })
            if (!result.ok) {
              throw new TransactionHttpError(409, { error: result.error })
            }
            updatedCount += 1
          }
          return {
            status: 200 as const,
            body: { ok: true, updatedCount },
          }
        }

        const [member] = await tx
          .select({ id: schema.organizationMemberships.userId })
          .from(schema.organizationMemberships)
          .where(
            and(
              eq(schema.organizationMemberships.userId, parsed.data.userId),
              eq(schema.organizationMemberships.organizationId, organizationId),
              eq(schema.organizationMemberships.status, 'active'),
            ),
          )
          .limit(1)

        if (!member) {
          throw new TransactionHttpError(404, {
            error: 'Employee not found in organization.',
          })
        }

        const result = await adjustUserBalanceTx(tx, {
          organizationId,
          userId: parsed.data.userId,
          actorUserId: context.userId,
          leaveType: parsed.data.leaveType,
          deltaDays: parsed.data.deltaDays,
          action: parsed.data.deltaDays >= 0 ? 'credit' : 'debit',
          leaveEntryId: null,
          reason: parsed.data.reason || 'Admin balance adjustment',
          allowNegativeCheck: true,
          now,
        })
        if (!result.ok) {
          throw new TransactionHttpError(409, { error: result.error })
        }
        return {
          status: 200 as const,
          body: { ok: true, balanceBefore: result.before, balanceAfter: result.after },
        }
      })

      return NextResponse.json(outcome.body, { status: outcome.status })
    } catch (error) {
      if (error instanceof TransactionHttpError) {
        return NextResponse.json(error.body, { status: error.status })
      }
      console.error('[admin/leaves] patch failed:', error)
      return NextResponse.json({ error: 'Unable to update leave record.' }, { status: 500 })
    }
  })
}

export async function DELETE(request: Request) {
  return withTenantRoute('members:manage', async (context) => {
    const leaveId = new URL(request.url).searchParams.get('id')?.trim()
    if (!leaveId) {
      return NextResponse.json({ error: 'Leave id is required.' }, { status: 400 })
    }

    try {
      const organizationId = context.organizationId
      const now = new Date()

      const found = await withTenantTransaction(async (tx) => {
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
              eq(schema.leaveEntries.organizationId, organizationId),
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
            actorUserId: context.userId,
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
    } catch (error) {
      console.error('[admin/leaves] delete failed:', error)
      return NextResponse.json({ error: 'Unable to delete leave entry.' }, { status: 500 })
    }
  })
}
