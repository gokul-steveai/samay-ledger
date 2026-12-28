import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import {
  AUTH_COOKIE_NAME,
  verifySessionToken,
  type AuthUser,
} from '@/adapters/auth/session'
import { hasPermission, type Permission } from '@/core/config/rbac'

export async function getSessionUser(): Promise<AuthUser | null> {
  const store = await cookies()
  return verifySessionToken(store.get(AUTH_COOKIE_NAME)?.value)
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
