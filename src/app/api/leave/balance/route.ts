import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/adapters/auth/guards'
import { LeaveTypeSchema } from '@/core/schemas/domain'
import { createId } from '@/core/utils/date'
import { getPool, isDatabaseConfigured } from '@/lib/db'
import { checkRateLimit, getClientKey } from '@/lib/rateLimit'

const AdjustSchema = z.object({
  leaveType: LeaveTypeSchema,
  deltaDays: z.number().finite().refine((v) => v !== 0, 'Delta must be non-zero'),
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

  const pool = getPool()
  const [balRes, logRes] = await Promise.all([
    pool.query(
      `SELECT leave_type, balance_days, updated_at FROM leave_balances WHERE user_id = $1`,
      [auth.user.id],
    ),
    pool.query(
      `SELECT id, leave_type, action, delta_days, balance_before, balance_after, leave_entry_id, reason, created_at
       FROM leave_audit_logs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [auth.user.id],
    ),
  ])

  return NextResponse.json({
    balances: balRes.rows,
    auditLogs: logRes.rows,
  })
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

  const auth = await requirePermission('leave:write')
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

    const pool = getPool()
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const now = Date.now()

      await client.query(
        `INSERT INTO leave_balances (user_id, leave_type, balance_days, updated_at)
         VALUES ($1, $2, 0, $3)
         ON CONFLICT (user_id, leave_type) DO NOTHING`,
        [auth.user.id, parsed.data.leaveType, now],
      )

      const locked = await client.query<{ balance_days: number }>(
        `SELECT balance_days FROM leave_balances
         WHERE user_id = $1 AND leave_type = $2 FOR UPDATE`,
        [auth.user.id, parsed.data.leaveType],
      )
      const before = Number(locked.rows[0]?.balance_days ?? 0)
      const after = Math.round((before + parsed.data.deltaDays) * 100) / 100

      if (parsed.data.leaveType !== 'holiday' && after < 0) {
        await client.query('ROLLBACK')
        return NextResponse.json(
          { error: `Insufficient balance (${before}d available).` },
          { status: 409 },
        )
      }

      const nextAfter = Math.max(0, after)
      await client.query(
        `UPDATE leave_balances SET balance_days = $3, updated_at = $4
         WHERE user_id = $1 AND leave_type = $2`,
        [auth.user.id, parsed.data.leaveType, nextAfter, now],
      )

      const auditId = createId()
      await client.query(
        `INSERT INTO leave_audit_logs
           (id, user_id, actor_user_id, leave_type, action, delta_days, balance_before, balance_after, leave_entry_id, reason, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          auditId,
          auth.user.id,
          auth.user.id,
          parsed.data.leaveType,
          parsed.data.action,
          parsed.data.deltaDays,
          before,
          nextAfter,
          parsed.data.leaveEntryId ?? null,
          parsed.data.reason,
          now,
        ],
      )

      await client.query('COMMIT')
      return NextResponse.json({
        ok: true,
        leaveType: parsed.data.leaveType,
        balanceBefore: before,
        balanceAfter: nextAfter,
        auditId,
      })
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  } catch {
    return NextResponse.json(
      { error: 'Unable to update leave balance.' },
      { status: 400 },
    )
  }
}
