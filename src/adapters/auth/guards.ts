import { and, eq } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import {
  AUTH_COOKIE_NAME,
  verifySessionToken,
  type AuthUser,
} from '@/adapters/auth/session'
import { hasPermission, type Permission, type Role } from '@/core/config/rbac'
import { getDb, schema } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'

export async function getSessionUser(): Promise<AuthUser | null> {
  const store = await cookies()
  const parsed = verifySessionToken(store.get(AUTH_COOKIE_NAME)?.value)
  if (!parsed) return null

  if (!isDatabaseConfigured()) return parsed

  try {
    const db = getDb()
    const [row] = await db
      .select({
        id: schema.users.id,
        organizationId: schema.users.organizationId,
        name: schema.users.name,
        email: schema.users.email,
        role: schema.users.role,
        emailVerifiedAt: schema.users.emailVerifiedAt,
        createdAt: schema.users.createdAt,
      })
      .from(schema.users)
      .where(eq(schema.users.id, parsed.id))
      .limit(1)

    if (!row || !row.emailVerifiedAt) return null

    const preferredOrgId = parsed.activeOrgId ?? row.organizationId
    let activeOrgId = row.organizationId ?? undefined
    let activeRole = row.role as Role

    if (preferredOrgId) {
      const [membership] = await db
        .select({
          organizationId: schema.organizationMemberships.organizationId,
          role: schema.organizationMemberships.role,
        })
        .from(schema.organizationMemberships)
        .where(
          and(
            eq(schema.organizationMemberships.userId, row.id),
            eq(schema.organizationMemberships.organizationId, preferredOrgId),
            eq(schema.organizationMemberships.status, 'active'),
          ),
        )
        .limit(1)

      if (membership) {
        activeOrgId = membership.organizationId
        activeRole = membership.role as Role
      }
    }

    return {
      id: row.id,
      name: row.name,
      email: row.email,
      role: activeRole,
      ...(activeOrgId ? { activeOrgId } : {}),
      createdAt: row.createdAt.getTime(),
    }
  } catch (err) {
    console.error('[auth/guards] session DB check failed:', err)
    return null
  }
}

export async function requirePermission(
  permission: Permission,
): Promise<{ user: AuthUser } | { error: NextResponse }> {
  const user = await getSessionUser()
  if (!user) {
    return {
      error: NextResponse.json(
        { error: 'Authentication required.' },
        { status: 401 },
      ),
    }
  }
  if (!hasPermission(user.role, permission)) {
    return {
      error: NextResponse.json(
        { error: `Role "${user.role}" lacks permission: ${permission}` },
        { status: 403 },
      ),
    }
  }
  return { user }
}
