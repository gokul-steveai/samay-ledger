import { and, desc, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/adapters/auth/guards'
import { findUserOrganizationId } from '@/adapters/auth/repository'
import { hasPermission } from '@/core/config/rbac'
import { LeaveTypeSchema } from '@/core/schemas/domain'
import { createId } from '@/core/utils/date'
import { getDb, schema } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'
import { checkRateLimit, getClientKey } from '@/lib/rateLimit'

const AdjustSchema = z.object({
  leaveType: LeaveTypeSchema,
  deltaDays: z.number().refine((value) => value !== 0, 'Delta must be non-zero'),
  action: z.enum(['credit', 'debit', 'apply', 'cancel']),
  leaveEntryId: z.string().nullable().optional(),
  reason: z.string().max(300).default(''),
})

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const auth = await requirePermission('leave:read')
  if ('error' in auth) return auth.error

  try {
    const organizationId =
      auth.user.activeOrgId ?? (await findUserOrganizationId(auth.user.id))
    const db = getDb()
    const canViewAuditLogs = hasPermission(auth.user.role, 'members:manage')
    const [balRows, logRows] = await Promise.all([
      db
        .select({
          leave_type: schema.leaveBalances.leaveType,
          balance_days: schema.leaveBalances.balanceDays,
          updated_at: schema.leaveBalances.updatedAt,
        })
        .from(schema.leaveBalances)
        .where(
          and(
            eq(schema.leaveBalances.organizationId, organizationId),
            eq(schema.leaveBalances.userId, auth.user.id),
          ),
        ),
      canViewAuditLogs
        ? db
            .select({
              id: schema.leaveAuditLogs.id,
              leave_type: schema.leaveAuditLogs.leaveType,
              action: schema.leaveAuditLogs.action,
              delta_days: schema.leaveAuditLogs.deltaDays,
              balance_before: schema.leaveAuditLogs.balanceBefore,
              balance_after: schema.leaveAuditLogs.balanceAfter,
              leave_entry_id: schema.leaveAuditLogs.leaveEntryId,
              reason: schema.leaveAuditLogs.reason,
              created_at: schema.leaveAuditLogs.createdAt,
            })
            .from(schema.leaveAuditLogs)
            .where(
              and(
                eq(schema.leaveAuditLogs.organizationId, organizationId),
                eq(schema.leaveAuditLogs.userId, auth.user.id),
              ),
            )
            .orderBy(desc(schema.leaveAuditLogs.createdAt))
            .limit(100)
        : Promise.resolve([]),
    ])

    return NextResponse.json({
      balances: balRows,
      auditLogs: logRows,
    })
  } catch (err) {
    console.error('[leave/balance] load failed:', err)
    return NextResponse.json({ error: 'Unable to load leave balances.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const rl = checkRateLimit(getClientKey(request, 'leave-balance'), 30, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many balance updates.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    )
  }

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
    const parsed = AdjustSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid balance adjustment', issues: parsed.error.issues },
        { status: 400 },
      )
    }

    const organizationId =
      auth.user.activeOrgId ?? (await findUserOrganizationId(auth.user.id))
    const now = new Date()
    const auditId = createId()

    const outcome = await getDb().transaction(async (tx) => {
      await tx
        .insert(schema.leaveBalances)
        .values({
          organizationId,
          userId: auth.user.id,
          leaveType: parsed.data.leaveType,
          balanceDays: 0,
          updatedAt: now,
        })
        .onConflictDoNothing()

      const [locked] = await tx
        .select({ balanceDays: schema.leaveBalances.balanceDays })
        .from(schema.leaveBalances)
        .where(
          and(
            eq(schema.leaveBalances.organizationId, organizationId),
            eq(schema.leaveBalances.userId, auth.user.id),
            eq(schema.leaveBalances.leaveType, parsed.data.leaveType),
          ),
        )
        .for('update')

      const before = Number(locked?.balanceDays ?? 0)
      const after = Math.round((before + parsed.data.deltaDays) * 100) / 100

      if (parsed.data.leaveType !== 'holiday' && after < 0) {
        return {
          status: 409 as const,
          body: { error: `Insufficient balance (${before}d available).` },
        }
      }

      const nextAfter = Math.max(0, after)
      await tx
        .update(schema.leaveBalances)
        .set({ balanceDays: nextAfter, updatedAt: now })
        .where(
          and(
            eq(schema.leaveBalances.organizationId, organizationId),
            eq(schema.leaveBalances.userId, auth.user.id),
            eq(schema.leaveBalances.leaveType, parsed.data.leaveType),
          ),
        )

      await tx.insert(schema.leaveAuditLogs).values({
        id: auditId,
        organizationId,
        userId: auth.user.id,
        actorUserId: auth.user.id,
        leaveType: parsed.data.leaveType,
        action: parsed.data.action,
        deltaDays: parsed.data.deltaDays,
        balanceBefore: before,
        balanceAfter: nextAfter,
        leaveEntryId: parsed.data.leaveEntryId ?? null,
        reason: parsed.data.reason,
        createdAt: now,
      })

      return {
        status: 200 as const,
        body: {
          ok: true,
          leaveType: parsed.data.leaveType,
          balanceBefore: before,
          balanceAfter: nextAfter,
          auditId,
        },
      }
    })

    return NextResponse.json(outcome.body, { status: outcome.status })
  } catch (err) {
    console.error('[leave/balance] update failed:', err)
    return NextResponse.json({ error: 'Unable to update leave balance.' }, { status: 500 })
  }
}
