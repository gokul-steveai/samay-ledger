import { eq } from 'drizzle-orm'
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
    const [row] = await getDb()
      .select({
        id: schema.users.id,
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

    return {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role as Role,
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
