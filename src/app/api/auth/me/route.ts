import { NextResponse } from 'next/server'
import { z } from 'zod'
import { writeAuditLog } from '@/adapters/audit/logger'
import { getSessionUser } from '@/adapters/auth/guards'
import {
  findUserByEmail,
  findUserOrganizationId,
  listPublicUsers,
  listUserOrganizations,
  updateUserRole,
} from '@/adapters/auth/repository'
import { RoleSchema } from '@/adapters/auth/session'
import { canChangeUserRole, hasPermission, isSuperAdminUser } from '@/core/config/rbac'

export async function GET() {
  const user = await getSessionUser()
  if (!user) {
    return NextResponse.json({ user: null, members: [], organizations: [] })
  }
  const activeOrgId = user.activeOrgId ?? (await findUserOrganizationId(user.id))
  const [members, organizations] = await Promise.all([
    hasPermission(user.role, 'members:manage') ? listPublicUsers(activeOrgId) : Promise.resolve([]),
    listUserOrganizations(user.id),
  ])
  return NextResponse.json({ user: { ...user, activeOrgId }, members, organizations })
}

const RoleUpdateSchema = z.object({
  email: z.email(),
  role: RoleSchema,
})

export async function PATCH(request: Request) {
  const actor = await getSessionUser()
  if (!actor) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  try {
    const json: unknown = await request.json()
    const parsed = RoleUpdateSchema.safeParse(json)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid role update' }, { status: 400 })
    }

    const target = await findUserByEmail(parsed.data.email)
    if (!target) {
      return NextResponse.json({ error: 'Member not found' }, { status: 404 })
    }

    const actorStored = await findUserByEmail(actor.email)
    const isSuper = isSuperAdminUser({
      email: actor.email,
      isRootAdmin: actorStored?.isRootAdmin,
    })
    const actorOrgId = await findUserOrganizationId(actor.id)

    if (!isSuper && target.organizationId !== actorOrgId) {
      return NextResponse.json(
        { error: 'Forbidden: cannot manage members of another organization.' },
        { status: 403 },
      )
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

    const updated = await updateUserRole(parsed.data.email, parsed.data.role)
    await writeAuditLog({
      organizationId: target.organizationId ?? actorOrgId,
      category: 'user',
      action: 'user.role_updated',
      actorUserId: actor.id,
      targetUserId: target.id,
      entityType: 'user',
      entityId: target.id,
      summary: `Changed ${target.email} role from ${target.role} to ${parsed.data.role}`,
      metadata: { previousRole: target.role, nextRole: parsed.data.role },
    })

    return NextResponse.json({ user: updated })
  } catch (err) {
    console.error('[auth/me] role update failed:', err)
    return NextResponse.json({ error: 'Unable to update member role.' }, { status: 500 })
  }
}
