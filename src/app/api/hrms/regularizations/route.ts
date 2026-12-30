import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminRole } from '@/core/config/rbac'
import { withTenantRoute } from '@/lib/tenantContext'
import {
  createRegularization,
  isValidTimeString,
  listRegularizations,
  reviewRegularization,
} from '@/modules/approvals/application'

const CreateRegularizationSchema = z.object({
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  requestedCheckIn: z.string().refine(isValidTimeString, 'Use HH:MM format (24h).'),
  requestedCheckOut: z.string().refine(isValidTimeString, 'Use HH:MM format (24h).'),
  reason: z.string().trim().min(3).max(400),
})

const ReviewRegularizationSchema = z.object({
  id: z.string().min(1),
  status: z.enum(['approved', 'rejected']),
  reviewNote: z.string().max(300).default(''),
})

export async function GET(request: Request) {
  return withTenantRoute('sessions:read', async (context) => {
    try {
      const scope = new URL(request.url).searchParams.get('scope')
      const showAll = scope === 'org' && isAdminRole(context.role)
      const regularizations = await listRegularizations({
        onlyUserId: showAll ? undefined : context.userId,
      })
      return NextResponse.json({ regularizations })
    } catch (error) {
      console.error('[hrms/regularizations] list failed:', error)
      return NextResponse.json({ error: 'Unable to load regularization requests.' }, { status: 500 })
    }
  })
}

export async function POST(request: Request) {
  return withTenantRoute('sessions:write', async (context) => {
    try {
      const raw: unknown = await request.json()
      const parsed = CreateRegularizationSchema.safeParse(raw)
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? 'Invalid regularization payload.' },
          { status: 400 },
        )
      }

      if (parsed.data.requestedCheckOut <= parsed.data.requestedCheckIn) {
        return NextResponse.json(
          { error: 'Check-out time must be after check-in time.' },
          { status: 400 },
        )
      }

      const id = await createRegularization({
        userId: context.userId,
        workDate: parsed.data.workDate,
        requestedCheckIn: parsed.data.requestedCheckIn,
        requestedCheckOut: parsed.data.requestedCheckOut,
        reason: parsed.data.reason,
      })

      return NextResponse.json({ ok: true, id }, { status: 201 })
    } catch (error) {
      console.error('[hrms/regularizations] create failed:', error)
      return NextResponse.json({ error: 'Unable to submit regularization request.' }, { status: 500 })
    }
  })
}

export async function PATCH(request: Request) {
  return withTenantRoute('members:manage', async (context) => {
    try {
      const raw: unknown = await request.json()
      const parsed = ReviewRegularizationSchema.safeParse(raw)
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? 'Invalid review payload.' },
          { status: 400 },
        )
      }

      const result = await reviewRegularization({
        id: parsed.data.id,
        status: parsed.data.status,
        reviewNote: parsed.data.reviewNote,
        actorUserId: context.userId,
      })

      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: result.status })
      }
      return NextResponse.json({ ok: true })
    } catch (error) {
      console.error('[hrms/regularizations] review failed:', error)
      return NextResponse.json({ error: 'Unable to review regularization request.' }, { status: 500 })
    }
  })
}
