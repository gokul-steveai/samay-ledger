import { NextResponse } from 'next/server'
import { z } from 'zod'
import { writeAuditLog } from '@/adapters/audit/logger'
import {
  createTenantHoliday,
  deleteTenantHoliday,
  listTenantHolidays,
} from '@/adapters/repositories/tenantRepository'
import { withTenantRoute } from '@/lib/tenantContext'

const CreateHolidaySchema = z.object({
  holidayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format.'),
  name: z.string().min(2).max(100),
})

export async function GET() {
  return withTenantRoute('leave:read', async () => {
    try {
      const holidays = await listTenantHolidays()
      return NextResponse.json({ holidays })
    } catch (err) {
      console.error('[admin/holidays] load failed:', err)
      return NextResponse.json({ error: 'Unable to load holidays.' }, { status: 500 })
    }
  })
}

export async function POST(request: Request) {
  return withTenantRoute('members:manage', async (context) => {
    try {
      const raw: unknown = await request.json()
      const parsed = CreateHolidaySchema.safeParse(raw)
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? 'Invalid holiday details.' },
          { status: 400 },
        )
      }

      const holiday = await createTenantHoliday(parsed.data)
      if (holiday) {
        await writeAuditLog({
          organizationId: context.organizationId,
          category: 'holiday',
          action: 'holiday.created',
          actorUserId: context.userId,
          entityType: 'holiday',
          entityId: holiday.id,
          summary: `Added holiday ${holiday.name} (${holiday.holidayDate})`,
          metadata: { holidayDate: holiday.holidayDate, name: holiday.name },
        })
      }

      return NextResponse.json({ holiday }, { status: 201 })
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
  })
}

export async function DELETE(request: Request) {
  return withTenantRoute('members:manage', async (context) => {
    const id = new URL(request.url).searchParams.get('id')?.trim()
    if (!id) {
      return NextResponse.json({ error: 'Holiday id is required.' }, { status: 400 })
    }

    try {
      const deleted = await deleteTenantHoliday(id)
      if (!deleted) {
        return NextResponse.json({ error: 'Holiday not found.' }, { status: 404 })
      }
      await writeAuditLog({
        organizationId: context.organizationId,
        category: 'holiday',
        action: 'holiday.deleted',
        actorUserId: context.userId,
        entityType: 'holiday',
        entityId: deleted.id,
        summary: `Removed holiday (${deleted.id})`,
      })
      return NextResponse.json({ ok: true })
    } catch (err) {
      console.error('[admin/holidays] delete failed:', err)
      return NextResponse.json({ error: 'Unable to remove holiday.' }, { status: 500 })
    }
  })
}
