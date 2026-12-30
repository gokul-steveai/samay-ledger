import { AsyncLocalStorage } from 'node:async_hooks'
import { sql } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { requirePermission } from '@/adapters/auth/guards'
import {
  findUserByEmail,
  findUserOrganizationId,
} from '@/adapters/auth/repository'
import {
  isSuperAdminUser,
  type Permission,
  type Role,
} from '@/core/config/rbac'
import { getDb, type AppDatabase } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'

export interface TenantContext {
  organizationId: string
  userId: string
  email: string
  name: string
  role: Role
  isSuperAdmin: boolean
}

const tenantStorage = new AsyncLocalStorage<TenantContext>()

export function runWithTenantContext<Result>(
  context: TenantContext,
  callback: () => Result,
): Result {
  return tenantStorage.run(context, callback)
}

export function getTenantContext(): TenantContext | undefined {
  return tenantStorage.getStore()
}

export function requireTenantContext(): TenantContext {
  const context = tenantStorage.getStore()
  if (!context) {
    throw new Error('TenantContext is not active for this execution scope.')
  }
  return context
}

export function getTenantId(): string {
  return requireTenantContext().organizationId
}

export async function withTenantTransaction<Result>(
  callback: (
    tx: Parameters<Parameters<AppDatabase['transaction']>[0]>[0],
  ) => Promise<Result>,
): Promise<Result> {
  const organizationId = getTenantId()
  return getDb().transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('app.current_org_id', ${organizationId}, true)`,
    )
    return callback(tx)
  })
}

export async function withTenantRoute(
  permission: Permission,
  handler: (context: TenantContext) => Promise<Response>,
): Promise<Response> {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const auth = await requirePermission(permission)
  if ('error' in auth) return auth.error

  const [fallbackOrgId, stored] = await Promise.all([
    auth.user.activeOrgId ? Promise.resolve(auth.user.activeOrgId) : findUserOrganizationId(auth.user.id),
    findUserByEmail(auth.user.email),
  ])
  const organizationId = auth.user.activeOrgId ?? fallbackOrgId

  const context: TenantContext = {
    organizationId,
    userId: auth.user.id,
    email: auth.user.email,
    name: auth.user.name,
    role: auth.user.role,
    isSuperAdmin: isSuperAdminUser({
      email: auth.user.email,
      isRootAdmin: stored?.isRootAdmin,
    }),
  }

  return runWithTenantContext(context, () => handler(context))
}
