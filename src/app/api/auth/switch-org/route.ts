import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getSessionUser } from '@/adapters/auth/guards'
import { findMembership, listUserOrganizations } from '@/adapters/auth/repository'
import { createSessionToken, setSessionCookie } from '@/adapters/auth/session'
import type { Role } from '@/core/config/rbac'
import { isDatabaseConfigured } from '@/lib/db'

const SwitchOrgSchema = z.object({
  organizationId: z.string().min(1),
})

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const user = await getSessionUser()
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  }

  try {
    const raw: unknown = await request.json()
    const parsed = SwitchOrgSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid organizationId.' }, { status: 400 })
    }

    const membership = await findMembership(parsed.data.organizationId, user.id)
    if (!membership) {
      return NextResponse.json(
        { error: 'You do not have active access to this organization.' },
        { status: 403 },
      )
    }

    const nextUser = {
      ...user,
      activeOrgId: membership.organizationId,
      role: membership.role as Role,
    }
    const organizations = await listUserOrganizations(user.id)
    const token = createSessionToken(nextUser)
    const res = NextResponse.json({
      ok: true,
      user: nextUser,
      organizations,
    })
    setSessionCookie(res, token, request)
    return res
  } catch (error) {
    console.error('[auth/switch-org] failed:', error)
    return NextResponse.json({ error: 'Unable to switch organization.' }, { status: 500 })
  }
}
