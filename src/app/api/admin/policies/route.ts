import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/adapters/auth/guards'
import { repoGetUserOrganizationId } from '@/adapters/auth/repository'
import { LeaveTypeSchema } from '@/core/schemas/domain'
import { getPool, isDatabaseConfigured } from '@/lib/db'

const WorkPolicySchema = z.object({
  timezone: z.string().min(1).max(64),
  weekStartsOn: z.union([z.literal(0), z.literal(1)]),
  monHours: z.number().min(0).max(24),
  tueHours: z.number().min(0).max(24),
  wedHours: z.number().min(0).max(24),
  thuHours: z.number().min(0).max(24),
  friHours: z.number().min(0).max(24),
  satHours: z.number().min(0).max(24),
  sunHours: z.number().min(0).max(24),
})

const LeaveAccrualPolicySchema = z.object({
  leaveType: LeaveTypeSchema,
  accrualDaysPerMonth: z.number().min(0).max(31),
  annualCapDays: z.number().min(0).max(365),
  carryForwardLimitDays: z.number().min(0).max(365),
})

const UpdatePoliciesSchema = z.object({
  organizationName: z.string().min(2).max(100).optional(),
  workPolicy: WorkPolicySchema.optional(),
  leaveAccrualPolicies: z.array(LeaveAccrualPolicySchema).max(10).optional(),
})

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

  const [orgRes, workRes, accrualRes] = await Promise.all([
    pool.query<{ id: string; name: string; slug: string }>(
      `SELECT id, name, slug FROM organizations WHERE id = $1 LIMIT 1`,
      [organizationId],
    ),
    pool.query(
      `SELECT timezone, week_starts_on, mon_hours, tue_hours, wed_hours, thu_hours, fri_hours, sat_hours, sun_hours
       FROM organization_work_policies WHERE organization_id = $1 LIMIT 1`,
      [organizationId],
    ),
    pool.query(
      `SELECT leave_type, accrual_days_per_month, annual_cap_days, carry_forward_limit_days
       FROM leave_accrual_policies WHERE organization_id = $1 ORDER BY leave_type ASC`,
      [organizationId],
    ),
  ])

  const wp = workRes.rows[0]
  return NextResponse.json({
    organization: orgRes.rows[0] ?? null,
    workPolicy: wp
      ? {
          timezone: String(wp.timezone),
          weekStartsOn: Number(wp.week_starts_on) === 0 ? 0 : 1,
          monHours: Number(wp.mon_hours),
          tueHours: Number(wp.tue_hours),
          wedHours: Number(wp.wed_hours),
          thuHours: Number(wp.thu_hours),
          friHours: Number(wp.fri_hours),
          satHours: Number(wp.sat_hours),
          sunHours: Number(wp.sun_hours),
        }
      : {
          timezone: 'UTC',
          weekStartsOn: 1,
          monHours: 8.5,
          tueHours: 8.5,
          wedHours: 8.5,
          thuHours: 8.5,
          friHours: 8.5,
          satHours: 0,
          sunHours: 0,
        },
    leaveAccrualPolicies: accrualRes.rows.map((r) => ({
      leaveType: String(r.leave_type),
      accrualDaysPerMonth: Number(r.accrual_days_per_month),
      annualCapDays: Number(r.annual_cap_days),
      carryForwardLimitDays: Number(r.carry_forward_limit_days),
    })),
  })
}

export async function PUT(request: Request) {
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
    const parsed = UpdatePoliciesSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid policy payload', issues: parsed.error.issues },
        { status: 400 },
      )
    }

    const organizationId = await repoGetUserOrganizationId(auth.user.id)
    const pool = getPool()
    const client = await pool.connect()
    try {
      await client.query('BEGIN')

      if (parsed.data.organizationName) {
        await client.query(
          `UPDATE organizations SET name = $2, updated_at = NOW() WHERE id = $1`,
          [organizationId, parsed.data.organizationName.trim()],
        )
      }

      if (parsed.data.workPolicy) {
        const w = parsed.data.workPolicy
        await client.query(
          `INSERT INTO organization_work_policies
             (organization_id, timezone, week_starts_on, mon_hours, tue_hours, wed_hours, thu_hours, fri_hours, sat_hours, sun_hours, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW())
           ON CONFLICT (organization_id) DO UPDATE SET
             timezone = EXCLUDED.timezone,
             week_starts_on = EXCLUDED.week_starts_on,
             mon_hours = EXCLUDED.mon_hours,
             tue_hours = EXCLUDED.tue_hours,
             wed_hours = EXCLUDED.wed_hours,
             thu_hours = EXCLUDED.thu_hours,
             fri_hours = EXCLUDED.fri_hours,
             sat_hours = EXCLUDED.sat_hours,
             sun_hours = EXCLUDED.sun_hours,
             updated_at = NOW()`,
          [
            organizationId,
            w.timezone,
            w.weekStartsOn,
            w.monHours,
            w.tueHours,
            w.wedHours,
            w.thuHours,
            w.friHours,
            w.satHours,
            w.sunHours,
          ],
        )
      }

      if (parsed.data.leaveAccrualPolicies) {
        for (const p of parsed.data.leaveAccrualPolicies) {
          await client.query(
            `INSERT INTO leave_accrual_policies
               (organization_id, leave_type, accrual_days_per_month, annual_cap_days, carry_forward_limit_days, updated_at)
             VALUES ($1,$2,$3,$4,$5,NOW())
             ON CONFLICT (organization_id, leave_type) DO UPDATE SET
               accrual_days_per_month = EXCLUDED.accrual_days_per_month,
               annual_cap_days = EXCLUDED.annual_cap_days,
               carry_forward_limit_days = EXCLUDED.carry_forward_limit_days,
               updated_at = NOW()`,
            [
              organizationId,
              p.leaveType,
              p.accrualDaysPerMonth,
              p.annualCapDays,
              p.carryForwardLimitDays,
            ],
          )
        }
      }

      await client.query('COMMIT')
      return NextResponse.json({ ok: true })
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  } catch (err) {
    console.error('[admin/policies] update failed:', err)
    return NextResponse.json({ error: 'Unable to update organization policies.' }, { status: 500 })
  }
}
