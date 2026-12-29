import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  AUTH_COOKIE_NAME,
  RoleSchema,
  verifySessionToken,
} from '@/adapters/auth/session'
import {
  repoFindUserByEmail,
  repoGetUserOrganizationId,
  repoListPublicUsers,
  repoUpdateUserRole,
} from '@/adapters/auth/repository'
import { canChangeUserRole, hasPermission } from '@/core/config/rbac'

export async function GET() {
  const store = await cookies()
  const token = store.get(AUTH_COOKIE_NAME)?.value
  const user = verifySessionToken(token)
  if (!user) {
    return NextResponse.json({ user: null, members: [] })
  }
  const members = hasPermission(user.role, 'members:manage')
    ? await repoListPublicUsers(await repoGetUserOrganizationId(user.id))
    : []
  return NextResponse.json({ user, members })
}

const RoleUpdateSchema = z.object({
  email: z.email(),
  role: RoleSchema,
})

export async function PATCH(request: Request) {
  const store = await cookies()
  const token = store.get(AUTH_COOKIE_NAME)?.value
  const actor = verifySessionToken(token)
  if (!actor) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  try {
    const json: unknown = await request.json()
    const parsed = RoleUpdateSchema.safeParse(json)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid role update' }, { status: 400 })
    }

    const target = await repoFindUserByEmail(parsed.data.email)
    if (!target) {
      return NextResponse.json({ error: 'Member not found' }, { status: 404 })
    }

    const check = canChangeUserRole({
      actorRole: actor.role,
      targetEmail: target.email,
      targetIsRootAdmin: target.isRootAdmin,
      targetCurrentRole: target.role,
      nextRole: parsed.data.role,
    })

    if (!check.allowed) {
      return NextResponse.json(
        { error: check.reason ?? 'Forbidden: cannot modify this role.' },
        { status: 403 },
      )
    }

    const updated = await repoUpdateUserRole(parsed.data.email, parsed.data.role)
    return NextResponse.json({ user: updated })
  } catch (err) {
    console.error('[auth/me] role update failed:', err)
    return NextResponse.json({ error: 'Unable to update member role.' }, { status: 500 })
  }
}
