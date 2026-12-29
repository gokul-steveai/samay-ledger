import { and, asc, eq, inArray } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { writeAuditLog } from '@/adapters/audit/logger'
import { requirePermission } from '@/adapters/auth/guards'
import { repoGetUserOrganizationId } from '@/adapters/auth/repository'
import { getDb, schema } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'

const AccruableLeaveTypeSchema = z.enum(['pto', 'sick'])
const AccrualFrequencySchema = z.enum(['monthly', 'quarterly', 'half_yearly', 'annual'])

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
  leaveType: AccruableLeaveTypeSchema,
  accrualFrequency: AccrualFrequencySchema.default('monthly'),
  accrualDaysPerMonth: z.number().min(0).max(365),
  annualCapDays: z.number().min(0).max(365),
  carryForwardLimitDays: z.number().min(0).max(365),
})

const UpdatePoliciesSchema = z.object({
  organizationName: z.string().min(2).max(100).optional(),
  workPolicy: WorkPolicySchema.optional(),
  leaveAccrualPolicies: z.array(LeaveAccrualPolicySchema).max(4).optional(),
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

  try {
    const organizationId = await repoGetUserOrganizationId(auth.user.id)
    const db = getDb()

    const [[org], [wp], accrualRows] = await Promise.all([
      db
        .select({
          id: schema.organizations.id,
          name: schema.organizations.name,
          slug: schema.organizations.slug,
        })
        .from(schema.organizations)
        .where(eq(schema.organizations.id, organizationId))
        .limit(1),
      db
        .select()
        .from(schema.organizationWorkPolicies)
        .where(eq(schema.organizationWorkPolicies.organizationId, organizationId))
        .limit(1),
      db
        .select()
        .from(schema.leaveAccrualPolicies)
        .where(
          and(
            eq(schema.leaveAccrualPolicies.organizationId, organizationId),
            inArray(schema.leaveAccrualPolicies.leaveType, ['pto', 'sick']),
          ),
        )
        .orderBy(asc(schema.leaveAccrualPolicies.leaveType)),
    ])

    return NextResponse.json({
      organization: org ?? null,
      workPolicy: wp
        ? {
            timezone: wp.timezone,
            weekStartsOn: wp.weekStartsOn === 0 ? 0 : 1,
            monHours: Number(wp.monHours),
            tueHours: Number(wp.tueHours),
            wedHours: Number(wp.wedHours),
            thuHours: Number(wp.thuHours),
            friHours: Number(wp.friHours),
            satHours: Number(wp.satHours),
            sunHours: Number(wp.sunHours),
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
      leaveAccrualPolicies: accrualRows.map((row) => ({
        leaveType: row.leaveType,
        accrualFrequency: row.accrualFrequency,
        accrualDaysPerMonth: Number(row.accrualDaysPerMonth),
        annualCapDays: Number(row.annualCapDays),
        carryForwardLimitDays: Number(row.carryForwardLimitDays),
        lastAccruedAt: row.lastAccruedAt ? row.lastAccruedAt.getTime() : null,
      })),
    })
  } catch (err) {
    console.error('[admin/policies] load failed:', err)
    return NextResponse.json({ error: 'Unable to load organization policies.' }, { status: 500 })
  }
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
    const now = new Date()

    await getDb().transaction(async (tx) => {
      if (parsed.data.organizationName) {
        await tx
          .update(schema.organizations)
          .set({ name: parsed.data.organizationName.trim(), updatedAt: now })
          .where(eq(schema.organizations.id, organizationId))
      }

      if (parsed.data.workPolicy) {
        const workPolicy = parsed.data.workPolicy
        await tx
          .insert(schema.organizationWorkPolicies)
          .values({ organizationId, ...workPolicy, updatedAt: now })
          .onConflictDoUpdate({
            target: schema.organizationWorkPolicies.organizationId,
            set: { ...workPolicy, updatedAt: now },
          })
      }

      if (parsed.data.leaveAccrualPolicies) {
        await tx
          .delete(schema.leaveAccrualPolicies)
          .where(
            and(
              eq(schema.leaveAccrualPolicies.organizationId, organizationId),
              inArray(schema.leaveAccrualPolicies.leaveType, ['half_day', 'holiday']),
            ),
          )
        for (const policy of parsed.data.leaveAccrualPolicies) {
          await tx
            .insert(schema.leaveAccrualPolicies)
            .values({ organizationId, ...policy, updatedAt: now })
            .onConflictDoUpdate({
              target: [
                schema.leaveAccrualPolicies.organizationId,
                schema.leaveAccrualPolicies.leaveType,
              ],
              set: {
                accrualFrequency: policy.accrualFrequency,
                accrualDaysPerMonth: policy.accrualDaysPerMonth,
                annualCapDays: policy.annualCapDays,
                carryForwardLimitDays: policy.carryForwardLimitDays,
                updatedAt: now,
              },
            })
        }
      }

      await writeAuditLog(
        {
          organizationId,
          category: 'policy',
          action: 'policy.updated',
          actorUserId: auth.user.id,
          entityType: 'organization',
          entityId: organizationId,
          summary: 'Updated organization schedule and leave accrual policies',
          metadata: {
            organizationName: parsed.data.organizationName,
            workPolicyUpdated: Boolean(parsed.data.workPolicy),
            leavePoliciesUpdated: Boolean(parsed.data.leaveAccrualPolicies),
          },
          createdAt: now,
        },
        tx,
      )
    })

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[admin/policies] update failed:', err)
    return NextResponse.json({ error: 'Unable to update organization policies.' }, { status: 500 })
  }
}
