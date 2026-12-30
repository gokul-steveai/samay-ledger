import { randomUUID } from 'node:crypto'
import { and, asc, eq, sql } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { writeAuditLog } from '@/adapters/audit/logger'
import { requirePermission } from '@/adapters/auth/guards'
import { findUserByEmail } from '@/adapters/auth/repository'
import { isSuperAdminUser } from '@/core/config/rbac'
import { getDb, schema } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'

const CreateOrganizationSchema = z.object({
  name: z.string().min(2).max(100),
  slug: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must use lowercase letters, numbers, and hyphens.')
    .optional(),
})

function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
}

async function assertSuperAdmin() {
  const auth = await requirePermission('members:manage')
  if ('error' in auth) return auth
  const stored = await findUserByEmail(auth.user.email)
  if (!isSuperAdminUser({ email: auth.user.email, isRootAdmin: stored?.isRootAdmin })) {
    return {
      error: NextResponse.json(
        { error: 'Only the Super Admin can manage organizations.' },
        { status: 403 },
      ),
    }
  }
  return { user: auth.user }
}

const DEFAULT_ACCRUALS = [
  { leaveType: 'pto', accrualFrequency: 'monthly', accrualDaysPerMonth: 1.5, annualCapDays: 18, carryForwardLimitDays: 5 },
  { leaveType: 'sick', accrualFrequency: 'monthly', accrualDaysPerMonth: 1, annualCapDays: 12, carryForwardLimitDays: 0 },
] as const

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const check = await assertSuperAdmin()
  if ('error' in check) return check.error

  try {
    const rows = await getDb()
      .select({
        id: schema.organizations.id,
        name: schema.organizations.name,
        slug: schema.organizations.slug,
        createdAt: schema.organizations.createdAt,
        memberCount: sql<number>`count(${schema.organizationMemberships.userId})::int`,
      })
      .from(schema.organizations)
      .leftJoin(
        schema.organizationMemberships,
        and(
          eq(schema.organizationMemberships.organizationId, schema.organizations.id),
          eq(schema.organizationMemberships.status, 'active'),
        ),
      )
      .groupBy(
        schema.organizations.id,
        schema.organizations.name,
        schema.organizations.slug,
        schema.organizations.createdAt,
      )
      .orderBy(asc(schema.organizations.createdAt))

    return NextResponse.json({
      organizations: rows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        memberCount: Number(row.memberCount),
        createdAt: row.createdAt.getTime(),
      })),
    })
  } catch (err) {
    console.error('[admin/organizations] list failed:', err)
    return NextResponse.json({ error: 'Unable to load organizations.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const check = await assertSuperAdmin()
  if ('error' in check) return check.error

  try {
    const raw: unknown = await request.json()
    const parsed = CreateOrganizationSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid organization details.' },
        { status: 400 },
      )
    }

    const name = parsed.data.name.trim()
    const slug = parsed.data.slug ?? slugify(name)
    if (slug.length < 2) {
      return NextResponse.json(
        { error: 'Organization slug must be at least 2 characters.' },
        { status: 400 },
      )
    }

    const id = randomUUID()
    await getDb().transaction(async (tx) => {
      await tx.insert(schema.organizations).values({ id, name, slug })
      await tx.insert(schema.organizationWorkPolicies).values({ organizationId: id })
      await tx
        .insert(schema.leaveAccrualPolicies)
        .values(DEFAULT_ACCRUALS.map((policy) => ({ organizationId: id, ...policy })))
      await writeAuditLog(
        {
          organizationId: id,
          category: 'organization',
          action: 'organization.created',
          actorUserId: check.user.id,
          entityType: 'organization',
          entityId: id,
          summary: `Created organization ${name} (${slug})`,
          metadata: { slug },
        },
        tx,
      )
    })

    return NextResponse.json(
      { organization: { id, name, slug, memberCount: 0 } },
      { status: 201 },
    )
  } catch (err) {
    const code =
      (err as { code?: string; cause?: { code?: string } }).code ??
      (err as { cause?: { code?: string } }).cause?.code
    if (code === '23505') {
      return NextResponse.json(
        { error: 'An organization with this slug already exists.' },
        { status: 409 },
      )
    }
    console.error('[admin/organizations] create failed:', err)
    return NextResponse.json({ error: 'Unable to create organization.' }, { status: 500 })
  }
}
