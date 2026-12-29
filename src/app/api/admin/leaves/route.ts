import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/adapters/auth/guards'
import { repoGetUserOrganizationId } from '@/adapters/auth/repository'
import { LeaveTypeSchema } from '@/core/schemas/domain'
import { countLeaveDays } from '@/core/utils/leaveBalance'
import { getPool, isDatabaseConfigured } from '@/lib/db'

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

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const auth = await requirePermission('members:manage')
  if ('error' in auth) return auth.error

  const organizationId = await repoGetUserOrganizationId(auth.user.id)
  const pool = getPool()

  const [leavesRes, membersRes] = await Promise.all([
    pool.query(
      `SELECT
         le.id,
         le.user_id,
         u.name AS employee_name,
         u.email AS employee_email,
         le.start_date::text AS start_date,
         le.end_date::text AS end_date,
         le.type,
         le.hours_credited,
         le.status,
         le.note,
         le.reviewed_at
       FROM leave_entries le
       JOIN users u ON u.id = le.user_id
       WHERE u.organization_id = $1
       ORDER BY le.start_date DESC
       LIMIT 200`,
      [organizationId],
    ),
    pool.query(
      `SELECT
         u.id,
         u.name,
         u.email,
         COALESCE(
           jsonb_object_agg(lb.leave_type, lb.balance_days) FILTER (WHERE lb.leave_type IS NOT NULL),
           '{}'::jsonb
         ) AS balances
       FROM users u
       LEFT JOIN leave_balances lb ON lb.user_id = u.id
       WHERE u.organization_id = $1
       GROUP BY u.id, u.name, u.email
       ORDER BY u.name ASC`,
      [organizationId],
    ),
  ])

  return NextResponse.json({
    leaves: leavesRes.rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      employeeName: String(r.employee_name),
      employeeEmail: String(r.employee_email),
      startDate: String(r.start_date),
      endDate: String(r.end_date),
      type: String(r.type),
      hoursCredited: Number(r.hours_credited),
      status: String(r.status),
      note: String(r.note ?? ''),
      reviewedAt: r.reviewed_at ? new Date(r.reviewed_at as string).getTime() : null,
    })),
    employees: membersRes.rows.map((r) => ({
      userId: String(r.id),
      name: String(r.name),
      email: String(r.email),
      balances: (r.balances ?? {}) as Record<string, number>,
    })),
  })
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
    const pool = getPool()
    const client = await pool.connect()

    try {
      await client.query('BEGIN')
      const now = new Date()

      if (parsed.data.action === 'review') {
        const leaveRes = await client.query<{
          id: string
          user_id: string
          start_date: string
          end_date: string
          type: 'pto' | 'sick' | 'holiday' | 'half_day'
          status: string
        }>(
          `SELECT le.id, le.user_id, le.start_date::text, le.end_date::text, le.type, le.status
           FROM leave_entries le
           JOIN users u ON u.id = le.user_id
           WHERE le.id = $1 AND u.organization_id = $2
           FOR UPDATE`,
          [parsed.data.leaveId, organizationId],
        )

        const entry = leaveRes.rows[0]
        if (!entry) {
          await client.query('ROLLBACK')
          return NextResponse.json({ error: 'Leave entry not found.' }, { status: 404 })
        }

        if (entry.status === parsed.data.status) {
          await client.query('COMMIT')
          return NextResponse.json({ ok: true, status: entry.status })
        }

        await client.query(
          `UPDATE leave_entries
           SET status = $2, reviewed_by_user_id = $3, reviewed_at = $4, updated_at = $4
           WHERE id = $1`,
          [entry.id, parsed.data.status, auth.user.id, now],
        )

        // Synchronize balance when rejecting an active leave or re-approving a rejected leave
        const days = countLeaveDays(entry.start_date, entry.end_date, entry.type)
        if (entry.type !== 'holiday' && days > 0) {
          const delta =
            parsed.data.status === 'rejected'
              ? days
              : entry.status === 'rejected'
                ? -days
                : 0
          if (delta !== 0) {
            await client.query(
              `INSERT INTO leave_balances (user_id, leave_type, balance_days, updated_at)
               VALUES ($1, $2, 0, $3)
               ON CONFLICT (user_id, leave_type) DO NOTHING`,
              [entry.user_id, entry.type, now],
            )
            const locked = await client.query<{ balance_days: number }>(
              `SELECT balance_days FROM leave_balances
               WHERE user_id = $1 AND leave_type = $2 FOR UPDATE`,
              [entry.user_id, entry.type],
            )
            const before = Number(locked.rows[0]?.balance_days ?? 0)
            const after = Math.max(0, Math.round((before + delta) * 100) / 100)
            await client.query(
              `UPDATE leave_balances SET balance_days = $3, updated_at = $4
               WHERE user_id = $1 AND leave_type = $2`,
              [entry.user_id, entry.type, after, now],
            )
            await client.query(
              `INSERT INTO leave_audit_logs
                 (id, user_id, actor_user_id, leave_type, action, delta_days, balance_before, balance_after, leave_entry_id, reason, created_at)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
              [
                randomUUID(),
                entry.user_id,
                auth.user.id,
                entry.type,
                delta > 0 ? 'cancel' : 'apply',
                delta,
                before,
                after,
                entry.id,
                parsed.data.reason || `Admin marked leave as ${parsed.data.status}`,
                now,
              ],
            )
          }
        }

        await client.query('COMMIT')
        return NextResponse.json({ ok: true, status: parsed.data.status })
      }

      // action === 'adjust_balance'
      const memberCheck = await client.query(
        `SELECT id FROM users WHERE id = $1 AND organization_id = $2 LIMIT 1`,
        [parsed.data.userId, organizationId],
      )
      if (!memberCheck.rowCount) {
        await client.query('ROLLBACK')
        return NextResponse.json({ error: 'Employee not found in organization.' }, { status: 404 })
      }

      await client.query(
        `INSERT INTO leave_balances (user_id, leave_type, balance_days, updated_at)
         VALUES ($1, $2, 0, $3)
         ON CONFLICT (user_id, leave_type) DO NOTHING`,
        [parsed.data.userId, parsed.data.leaveType, now],
      )
      const locked = await client.query<{ balance_days: number }>(
        `SELECT balance_days FROM leave_balances
         WHERE user_id = $1 AND leave_type = $2 FOR UPDATE`,
        [parsed.data.userId, parsed.data.leaveType],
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
        [parsed.data.userId, parsed.data.leaveType, nextAfter, now],
      )
      await client.query(
        `INSERT INTO leave_audit_logs
           (id, user_id, actor_user_id, leave_type, action, delta_days, balance_before, balance_after, leave_entry_id, reason, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          randomUUID(),
          parsed.data.userId,
          auth.user.id,
          parsed.data.leaveType,
          parsed.data.deltaDays >= 0 ? 'credit' : 'debit',
          parsed.data.deltaDays,
          before,
          nextAfter,
          null,
          parsed.data.reason || 'Admin balance adjustment',
          now,
        ],
      )

      await client.query('COMMIT')
      return NextResponse.json({ ok: true, balanceBefore: before, balanceAfter: nextAfter })
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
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

  const organizationId = await repoGetUserOrganizationId(auth.user.id)
  const pool = getPool()
  const client = await pool.connect()

  try {
    await client.query('BEGIN')
    const res = await client.query<{
      id: string
      user_id: string
      start_date: string
      end_date: string
      type: 'pto' | 'sick' | 'holiday' | 'half_day'
      status: string
    }>(
      `SELECT le.id, le.user_id, le.start_date::text, le.end_date::text, le.type, le.status
       FROM leave_entries le
       JOIN users u ON u.id = le.user_id
       WHERE le.id = $1 AND u.organization_id = $2
       FOR UPDATE`,
      [leaveId, organizationId],
    )
    const entry = res.rows[0]
    if (!entry) {
      await client.query('ROLLBACK')
      return NextResponse.json({ error: 'Leave entry not found.' }, { status: 404 })
    }

    await client.query(`DELETE FROM leave_entries WHERE id = $1`, [entry.id])

    const days = countLeaveDays(entry.start_date, entry.end_date, entry.type)
    if (entry.type !== 'holiday' && entry.status !== 'rejected' && days > 0) {
      const now = new Date()
      await client.query(
        `INSERT INTO leave_balances (user_id, leave_type, balance_days, updated_at)
         VALUES ($1, $2, 0, $3)
         ON CONFLICT (user_id, leave_type) DO NOTHING`,
        [entry.user_id, entry.type, now],
      )
      const locked = await client.query<{ balance_days: number }>(
        `SELECT balance_days FROM leave_balances
         WHERE user_id = $1 AND leave_type = $2 FOR UPDATE`,
        [entry.user_id, entry.type],
      )
      const before = Number(locked.rows[0]?.balance_days ?? 0)
      const after = Math.round((before + days) * 100) / 100
      await client.query(
        `UPDATE leave_balances SET balance_days = $3, updated_at = $4
         WHERE user_id = $1 AND leave_type = $2`,
        [entry.user_id, entry.type, after, now],
      )
      await client.query(
        `INSERT INTO leave_audit_logs
           (id, user_id, actor_user_id, leave_type, action, delta_days, balance_before, balance_after, leave_entry_id, reason, created_at)
         VALUES ($1,$2,$3,$4,'cancel',$5,$6,$7,$8,'Deleted by admin',$9)`,
        [randomUUID(), entry.user_id, auth.user.id, entry.type, days, before, after, entry.id, now],
      )
    }

    await client.query('COMMIT')
    return NextResponse.json({ ok: true })
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('[admin/leaves] delete failed:', err)
    return NextResponse.json({ error: 'Unable to delete leave entry.' }, { status: 500 })
  } finally {
    client.release()
  }
}
