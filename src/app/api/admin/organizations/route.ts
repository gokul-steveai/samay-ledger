import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/adapters/auth/guards'
import { repoFindUserByEmail } from '@/adapters/auth/repository'
import { isSuperAdminUser } from '@/core/config/rbac'
import { getPool, isDatabaseConfigured } from '@/lib/db'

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
  const stored = await repoFindUserByEmail(auth.user.email)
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

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const check = await assertSuperAdmin()
  if ('error' in check) return check.error

  const pool = getPool()
  const res = await pool.query(
    `SELECT
       o.id,
       o.name,
       o.slug,
       o.created_at,
       COUNT(u.id)::int AS member_count
     FROM organizations o
     LEFT JOIN users u ON u.organization_id = o.id
     GROUP BY o.id, o.name, o.slug, o.created_at
     ORDER BY o.created_at ASC`,
  )

  return NextResponse.json({
    organizations: res.rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      slug: String(r.slug),
      memberCount: Number(r.member_count),
      createdAt: new Date(r.created_at as string).getTime(),
    })),
  })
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
    const pool = getPool()
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(
        `INSERT INTO organizations (id, name, slug) VALUES ($1, $2, $3)`,
        [id, name, slug],
      )
      await client.query(
        `INSERT INTO organization_work_policies (organization_id) VALUES ($1)`,
        [id],
      )
      const defaults = [
        ['pto', 1.5, 18, 5],
        ['sick', 1, 12, 0],
        ['half_day', 0.5, 6, 0],
        ['holiday', 0, 0, 0],
      ]
      for (const [leaveType, monthly, annualCap, carryForward] of defaults) {
        await client.query(
          `INSERT INTO leave_accrual_policies
             (organization_id, leave_type, accrual_days_per_month, annual_cap_days, carry_forward_limit_days)
           VALUES ($1, $2, $3, $4, $5)`,
          [id, leaveType, monthly, annualCap, carryForward],
        )
      }
      await client.query('COMMIT')
      return NextResponse.json(
        { organization: { id, name, slug, memberCount: 0 } },
        { status: 201 },
      )
    } catch (err) {
      await client.query('ROLLBACK')
      const code = (err as { code?: string }).code
      if (code === '23505') {
        return NextResponse.json(
          { error: 'An organization with this slug already exists.' },
          { status: 409 },
        )
      }
      throw err
    } finally {
      client.release()
    }
  } catch (err) {
    console.error('[admin/organizations] create failed:', err)
    return NextResponse.json({ error: 'Unable to create organization.' }, { status: 500 })
  }
}
