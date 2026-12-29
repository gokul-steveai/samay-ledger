import { randomUUID } from 'node:crypto'
import { and, asc, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { writeAuditLog } from '@/adapters/audit/logger'
import { requirePermission } from '@/adapters/auth/guards'
import { repoGetUserOrganizationId } from '@/adapters/auth/repository'
import { getDb, schema } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'

const CreateHolidaySchema = z.object({
  holidayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format.'),
  name: z.string().min(2).max(100),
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
    const organizationId = await repoGetUserOrganizationId(auth.user.id)
    const rows = await getDb()
      .select({
        id: schema.organizationHolidays.id,
        holidayDate: schema.organizationHolidays.holidayDate,
        name: schema.organizationHolidays.name,
        createdAt: schema.organizationHolidays.createdAt,
      })
      .from(schema.organizationHolidays)
      .where(eq(schema.organizationHolidays.organizationId, organizationId))
      .orderBy(asc(schema.organizationHolidays.holidayDate))

    return NextResponse.json({
      holidays: rows.map((row) => ({
        id: row.id,
        holidayDate: row.holidayDate,
        name: row.name,
        createdAt: row.createdAt.getTime(),
      })),
    })
  } catch (err) {
    console.error('[admin/holidays] load failed:', err)
    return NextResponse.json({ error: 'Unable to load holidays.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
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
    const parsed = CreateHolidaySchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid holiday details.' },
        { status: 400 },
      )
    }

    const organizationId = await repoGetUserOrganizationId(auth.user.id)
    const [created] = await getDb()
      .insert(schema.organizationHolidays)
      .values({
        id: randomUUID(),
        organizationId,
        holidayDate: parsed.data.holidayDate,
        name: parsed.data.name.trim(),
        createdByUserId: auth.user.id,
      })
      .returning()

    if (created) {
      await writeAuditLog({
        organizationId,
        category: 'holiday',
        action: 'holiday.created',
        actorUserId: auth.user.id,
        entityType: 'holiday',
        entityId: created.id,
        summary: `Added holiday ${created.name} (${created.holidayDate})`,
        metadata: { holidayDate: created.holidayDate, name: created.name },
      })
    }

    return NextResponse.json(
      {
        holiday: created
          ? {
              id: created.id,
              holidayDate: created.holidayDate,
              name: created.name,
              createdAt: created.createdAt.getTime(),
            }
          : null,
      },
      { status: 201 },
    )
  } catch (err) {
    const code =
      (err as { code?: string; cause?: { code?: string } }).code ??
      (err as { cause?: { code?: string } }).cause?.code
    if (code === '23505') {
      return NextResponse.json(
        { error: 'A holiday is already configured for this date.' },
        { status: 409 },
      )
    }
    console.error('[admin/holidays] create failed:', err)
    return NextResponse.json({ error: 'Unable to add holiday.' }, { status: 500 })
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

  const id = new URL(request.url).searchParams.get('id')?.trim()
  if (!id) {
    return NextResponse.json({ error: 'Holiday id is required.' }, { status: 400 })
  }

  try {
    const organizationId = await repoGetUserOrganizationId(auth.user.id)
    const [deleted] = await getDb()
      .delete(schema.organizationHolidays)
      .where(
        and(
          eq(schema.organizationHolidays.id, id),
          eq(schema.organizationHolidays.organizationId, organizationId),
        ),
      )
      .returning({ id: schema.organizationHolidays.id })

    if (!deleted) {
      return NextResponse.json({ error: 'Holiday not found.' }, { status: 404 })
    }
    await writeAuditLog({
      organizationId,
      category: 'holiday',
      action: 'holiday.deleted',
      actorUserId: auth.user.id,
      entityType: 'holiday',
      entityId: deleted.id,
      summary: `Removed holiday (${deleted.id})`,
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[admin/holidays] delete failed:', err)
    return NextResponse.json({ error: 'Unable to remove holiday.' }, { status: 500 })
  }
}
