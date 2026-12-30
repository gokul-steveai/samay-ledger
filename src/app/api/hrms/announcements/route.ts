import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withTenantRoute } from '@/lib/tenantContext'
import {
  createTenantAnnouncement,
  deleteTenantAnnouncement,
  listTenantAnnouncements,
} from '@/modules/people/application'

const CreateAnnouncementSchema = z.object({
  title: z.string().trim().min(1).max(160),
  body: z.string().trim().min(1).max(2000),
  category: z.enum(['general', 'policy', 'event', 'hr']).default('general'),
  pinned: z.boolean().default(false),
})

export async function GET() {
  return withTenantRoute('sessions:read', async () => {
    try {
      const announcements = await listTenantAnnouncements()
      return NextResponse.json({ announcements })
    } catch (error) {
      console.error('[hrms/announcements] list failed:', error)
      return NextResponse.json({ error: 'Unable to load announcements.' }, { status: 500 })
    }
  })
}

export async function POST(request: Request) {
  return withTenantRoute('members:manage', async (context) => {
    try {
      const raw: unknown = await request.json()
      const parsed = CreateAnnouncementSchema.safeParse(raw)
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? 'Invalid announcement payload.' },
          { status: 400 },
        )
      }

      const announcement = await createTenantAnnouncement({
        ...parsed.data,
        authorUserId: context.userId,
      })

      return NextResponse.json(
        {
          ok: true,
          announcement: { ...announcement, authorName: context.name },
        },
        { status: 201 },
      )
    } catch (error) {
      console.error('[hrms/announcements] create failed:', error)
      return NextResponse.json({ error: 'Unable to post announcement.' }, { status: 500 })
    }
  })
}

export async function DELETE(request: Request) {
  return withTenantRoute('members:manage', async (context) => {
    const announcementId = new URL(request.url).searchParams.get('id')?.trim()
    if (!announcementId) {
      return NextResponse.json({ error: 'Announcement id is required.' }, { status: 400 })
    }

    try {
      const deleted = await deleteTenantAnnouncement(announcementId, context.userId)
      if (!deleted) {
        return NextResponse.json({ error: 'Announcement not found.' }, { status: 404 })
      }
      return NextResponse.json({ ok: true })
    } catch (error) {
      console.error('[hrms/announcements] delete failed:', error)
      return NextResponse.json({ error: 'Unable to delete announcement.' }, { status: 500 })
    }
  })
}
