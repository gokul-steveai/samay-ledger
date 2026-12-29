import { and, desc, eq, inArray } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { AUDIT_CATEGORIES, type AuditCategory } from '@/adapters/audit/logger'
import { requirePermission } from '@/adapters/auth/guards'
import {
  repoFindUserByEmail,
  repoGetUserOrganizationId,
} from '@/adapters/auth/repository'
import { isSuperAdminUser } from '@/core/config/rbac'
import { getDb, schema } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'

export async function GET(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const auth = await requirePermission('members:manage')
  if ('error' in auth) return auth.error

  try {
    const url = new URL(request.url)
    const categoryParam = url.searchParams.get('category')?.trim() ?? ''
    const orgParam = url.searchParams.get('organizationId')?.trim() ?? ''
    const rawLimit = Number(url.searchParams.get('limit') ?? '100')
    const limit = Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(250, Math.round(rawLimit)))
      : 100

    const stored = await repoFindUserByEmail(auth.user.email)
    const isSuper = isSuperAdminUser({
      email: auth.user.email,
      isRootAdmin: stored?.isRootAdmin,
    })
    const ownOrgId = await repoGetUserOrganizationId(auth.user.id)
    const organizationId = isSuper && orgParam ? orgParam : ownOrgId

    const conditions = [eq(schema.auditLogs.organizationId, organizationId)]
    if (
      categoryParam &&
      categoryParam !== 'all' &&
      AUDIT_CATEGORIES.includes(categoryParam as AuditCategory)
    ) {
      conditions.push(eq(schema.auditLogs.category, categoryParam))
    }

    const db = getDb()
    const rows = await db
      .select()
      .from(schema.auditLogs)
      .where(and(...conditions))
      .orderBy(desc(schema.auditLogs.createdAt))
      .limit(limit)

    const userIds = Array.from(
      new Set(
        rows
          .flatMap((row) => [row.actorUserId, row.targetUserId])
          .filter((value): value is string => Boolean(value)),
      ),
    )

    const userMap = new Map<string, { name: string; email: string }>()
    if (userIds.length > 0) {
      const matchedUsers = await db
        .select({
          id: schema.users.id,
          name: schema.users.name,
          email: schema.users.email,
        })
        .from(schema.users)
        .where(inArray(schema.users.id, userIds))
      for (const user of matchedUsers) {
        userMap.set(user.id, { name: user.name, email: user.email })
      }
    }

    return NextResponse.json({
      logs: rows.map((row) => ({
        id: row.id,
        organizationId: row.organizationId,
        category: row.category,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        summary: row.summary,
        metadata: row.metadata,
        createdAt: row.createdAt.getTime(),
        actor: row.actorUserId ? (userMap.get(row.actorUserId) ?? null) : null,
        target: row.targetUserId ? (userMap.get(row.targetUserId) ?? null) : null,
      })),
    })
  } catch (err) {
    console.error('[admin/audit-logs] load failed:', err)
    return NextResponse.json({ error: 'Unable to load audit logs.' }, { status: 500 })
  }
}
