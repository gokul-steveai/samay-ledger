import { NextResponse } from 'next/server'
import { writeAuditLog } from '@/adapters/audit/logger'
import {
  deleteTenantUser,
  findTenantUserById,
} from '@/adapters/repositories/tenantRepository'
import { ROOT_ADMIN_EMAIL } from '@/core/config/rbac'
import { withTenantRoute } from '@/lib/tenantContext'

export async function DELETE(request: Request) {
  return withTenantRoute('members:manage', async (context) => {
    const targetId = new URL(request.url).searchParams.get('id')?.trim()
    if (!targetId) {
      return NextResponse.json({ error: 'User id is required.' }, { status: 400 })
    }

    if (targetId === context.userId) {
      return NextResponse.json(
        { error: 'You cannot remove your own account.' },
        { status: 400 },
      )
    }

    try {
      const target = await findTenantUserById(targetId)
      if (!target) {
        return NextResponse.json(
          { error: 'User not found in organization.' },
          { status: 404 },
        )
      }

      if (target.isRootAdmin || target.email.toLowerCase() === ROOT_ADMIN_EMAIL) {
        return NextResponse.json(
          { error: 'Root admin cannot be removed.' },
          { status: 403 },
        )
      }

      await deleteTenantUser(target.id)
      await writeAuditLog({
        organizationId: context.organizationId,
        category: 'user',
        action: 'user.removed',
        actorUserId: context.userId,
        entityType: 'user',
        entityId: target.id,
        summary: `Removed user ${target.email} from organization`,
        metadata: { email: target.email },
      })
      return NextResponse.json({ ok: true })
    } catch (err) {
      console.error('[admin/users] delete failed:', err)
      return NextResponse.json({ error: 'Unable to remove user.' }, { status: 500 })
    }
  })
}
