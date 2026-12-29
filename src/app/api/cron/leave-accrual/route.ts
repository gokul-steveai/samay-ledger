import { and, eq, inArray } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { writeAuditLog } from '@/adapters/audit/logger'
import { requirePermission } from '@/adapters/auth/guards'
import {
  isAccrualDue,
  type AccrualFrequency,
} from '@/core/utils/leaveBalance'
import { getDb, schema } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'

async function isAuthorizedCron(request: Request): Promise<boolean> {
  const cronSecret = process.env.CRON_SECRET?.trim()
  const authHeader = request.headers.get('authorization')?.trim()
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true
  }
  const auth = await requirePermission('members:manage')
  return !('error' in auth)
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const authorized = await isAuthorizedCron(request)
  if (!authorized) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const db = getDb()
    const now = new Date()
    const policies = await db
      .select()
      .from(schema.leaveAccrualPolicies)
      .where(inArray(schema.leaveAccrualPolicies.leaveType, ['pto', 'sick']))

    let policiesProcessed = 0
    let creditsApplied = 0

    for (const policy of policies) {
      const rate = Number(policy.accrualDaysPerMonth)
      const frequency = policy.accrualFrequency as AccrualFrequency
      if (rate <= 0) continue
      if (!isAccrualDue(frequency, policy.lastAccruedAt, now)) continue

      await db.transaction(async (tx) => {
        const orgUsers = await tx
          .select({ id: schema.users.id })
          .from(schema.users)
          .where(eq(schema.users.organizationId, policy.organizationId))

        for (const employee of orgUsers) {
          await tx
            .insert(schema.leaveBalances)
            .values({
              userId: employee.id,
              leaveType: policy.leaveType,
              balanceDays: 0,
              updatedAt: now,
            })
            .onConflictDoNothing()

          const [locked] = await tx
            .select({ balanceDays: schema.leaveBalances.balanceDays })
            .from(schema.leaveBalances)
            .where(
              and(
                eq(schema.leaveBalances.userId, employee.id),
                eq(schema.leaveBalances.leaveType, policy.leaveType),
              ),
            )
            .for('update')

          const before = Number(locked?.balanceDays ?? 0)
          const cap = Number(policy.annualCapDays)
          const unclamped = Math.round((before + rate) * 100) / 100
          const after = cap > 0 ? Math.min(cap, unclamped) : unclamped
          const actualDelta = Math.round((after - before) * 100) / 100

          if (actualDelta <= 0) continue

          await tx
            .update(schema.leaveBalances)
            .set({ balanceDays: after, updatedAt: now })
            .where(
              and(
                eq(schema.leaveBalances.userId, employee.id),
                eq(schema.leaveBalances.leaveType, policy.leaveType),
              ),
            )

          await writeAuditLog(
            {
              organizationId: policy.organizationId,
              category: 'leave',
              action: 'leave.accrual_credited',
              actorUserId: null,
              targetUserId: employee.id,
              entityType: 'leave_balance',
              entityId: `${employee.id}:${policy.leaveType}`,
              summary: `Scheduled ${frequency.replace('_', ' ')} accrual (+${actualDelta}d ${policy.leaveType})`,
              metadata: {
                leaveType: policy.leaveType,
                frequency,
                deltaDays: actualDelta,
                balanceBefore: before,
                balanceAfter: after,
              },
              createdAt: now,
            },
            tx,
          )

          creditsApplied += 1
        }

        await tx
          .update(schema.leaveAccrualPolicies)
          .set({ lastAccruedAt: now, updatedAt: now })
          .where(
            and(
              eq(schema.leaveAccrualPolicies.organizationId, policy.organizationId),
              eq(schema.leaveAccrualPolicies.leaveType, policy.leaveType),
            ),
          )
      })

      policiesProcessed += 1
    }

    return NextResponse.json({
      ok: true,
      policiesProcessed,
      creditsApplied,
      executedAt: now.toISOString(),
    })
  } catch (err) {
    console.error('[cron/leave-accrual] failed:', err)
    return NextResponse.json(
      { error: 'Unable to run scheduled leave accrual.' },
      { status: 500 },
    )
  }
}

export async function GET(request: Request) {
  return POST(request)
}
