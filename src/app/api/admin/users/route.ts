import { and, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { writeAuditLog } from '@/adapters/audit/logger'
import { requirePermission } from '@/adapters/auth/guards'
import { repoGetUserOrganizationId } from '@/adapters/auth/repository'
import { ROOT_ADMIN_EMAIL } from '@/core/config/rbac'
import { getDb, schema } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'

export async function DELETE(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const auth = await requirePermission('members:manage')
  if ('error' in auth) return auth.error

  const targetId = new URL(request.url).searchParams.get('id')?.trim()
  if (!targetId) {
    return NextResponse.json({ error: 'User id is required.' }, { status: 400 })
  }

  if (targetId === auth.user.id) {
    return NextResponse.json(
      { error: 'You cannot remove your own account.' },
      { status: 400 },
    )
  }

  const orgId = await repoGetUserOrganizationId(auth.user.id)
  const db = getDb()
  const [target] = await db
    .select({
      id: schema.users.id,
      email: schema.users.email,
      isRootAdmin: schema.users.isRootAdmin,
    })
    .from(schema.users)
    .where(
      and(
        eq(schema.users.id, targetId),
        eq(schema.users.organizationId, orgId),
      ),
    )
    .limit(1)

  if (!target) {
    return NextResponse.json({ error: 'User not found in organization.' }, { status: 404 })
  }

  if (target.isRootAdmin || target.email.toLowerCase() === ROOT_ADMIN_EMAIL) {
    return NextResponse.json(
      { error: 'Root admin cannot be removed.' },
      { status: 403 },
    )
  }

  await db.delete(schema.users).where(eq(schema.users.id, target.id))
  await writeAuditLog({
    organizationId: orgId,
    category: 'user',
    action: 'user.removed',
    actorUserId: auth.user.id,
    entityType: 'user',
    entityId: target.id,
    summary: `Removed user ${target.email} from organization`,
    metadata: { email: target.email },
  })
  return NextResponse.json({ ok: true })
}
