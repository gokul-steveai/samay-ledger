import { randomUUID } from 'node:crypto'
import { and, eq, inArray } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { writeAuditLog } from '@/adapters/audit/logger'
import { requirePermission } from '@/adapters/auth/guards'
import {
  findUserByEmail,
  findUserOrganizationId,
} from '@/adapters/auth/repository'
import { isSuperAdminUser } from '@/core/config/rbac'
import { resolveAccrualStrategy } from '@/core/strategies/accrualStrategy'
import type { AccrualFrequency } from '@/core/utils/leaveBalance'
import { getDb, schema } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'

async function resolveCronScope(
  request: Request,
): Promise<{ ok: true; organizationId: string | null } | { ok: false }> {
  const cronSecret = process.env.CRON_SECRET?.trim()
  const authHeader = request.headers.get('authorization')?.trim()
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return { ok: true, organizationId: null }
  }

  const auth = await requirePermission('members:manage')
  if ('error' in auth) return { ok: false }

  const stored = await findUserByEmail(auth.user.email)
  const isSuper = isSuperAdminUser({
    email: auth.user.email,
    isRootAdmin: stored?.isRootAdmin,
  })
  if (isSuper) return { ok: true, organizationId: null }

  const organizationId = await findUserOrganizationId(auth.user.id)
  return { ok: true, organizationId }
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
    const filter = scope.organizationId
      ? and(
        inArray(schema.leaveAccrualPolicies.leaveType, ['pto', 'sick']),
        eq(schema.leaveAccrualPolicies.organizationId, scope.organizationId),
      )
      : inArray(schema.leaveAccrualPolicies.leaveType, ['pto', 'sick'])

    const policies = await db
      .select()
      .from(schema.leaveAccrualPolicies)
      .where(filter)

    let policiesProcessed = 0
    let creditsApplied = 0

    for (const policy of policies) {
      const rate = Number(policy.accrualDaysPerMonth)
      const frequency = policy.accrualFrequency as AccrualFrequency
      if (rate <= 0) continue
      if (!resolveAccrualStrategy(frequency).isDue(policy.lastAccruedAt, now)) continue

      await db.transaction(async (tx) => {
        const orgUsers = await tx
          .select({ id: schema.organizationMemberships.userId })
          .from(schema.organizationMemberships)
          .where(
            and(
              eq(schema.organizationMemberships.organizationId, policy.organizationId),
              eq(schema.organizationMemberships.status, 'active'),
            ),
          )

        for (const employee of orgUsers) {
          await tx
            .insert(schema.leaveBalances)
            .values({
              organizationId: policy.organizationId,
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
                eq(schema.leaveBalances.organizationId, policy.organizationId),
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
                eq(schema.leaveBalances.organizationId, policy.organizationId),
                eq(schema.leaveBalances.userId, employee.id),
                eq(schema.leaveBalances.leaveType, policy.leaveType),
              ),
            )

          const reason = `Scheduled ${frequency.replace('_', ' ')} accrual`
          await tx.insert(schema.leaveAuditLogs).values({
            id: randomUUID(),
            organizationId: policy.organizationId,
            userId: employee.id,
            actorUserId: null,
            leaveType: policy.leaveType,
            action: 'credit',
            deltaDays: actualDelta,
            balanceBefore: before,
            balanceAfter: after,
            leaveEntryId: null,
            reason,
            createdAt: now,
          })

          await writeAuditLog(
            {
              organizationId: policy.organizationId,
              category: 'leave',
              action: 'leave.accrual_credited',
              actorUserId: null,
              targetUserId: employee.id,
              entityType: 'leave_balance',
              entityId: `${employee.id}:${policy.leaveType}`,
              summary: `${reason} (+${actualDelta}d ${policy.leaveType})`,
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
