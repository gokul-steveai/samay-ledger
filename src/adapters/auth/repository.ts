import { randomUUID } from 'node:crypto'
import { asc, desc, eq } from 'drizzle-orm'
import type { Role } from '@/core/config/rbac'
import { getDb, schema } from '@/db'
import { hashPassword, type AuthUser } from './session'

export interface StoredAuthUser extends AuthUser {
  passwordHash: string
  isRootAdmin: boolean
}

function rowToStored(row: typeof schema.users.$inferSelect): StoredAuthUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.passwordHash,
    role: row.role as Role,
    isRootAdmin: row.isRootAdmin,
    createdAt: row.createdAt.getTime(),
  }
}

export function toPublicUser(user: StoredAuthUser): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  }
}

export async function repoFindUserByEmail(
  email: string,
): Promise<StoredAuthUser | null> {
  const normalized = email.trim().toLowerCase()
  const [row] = await getDb()
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, normalized))
    .limit(1)
  return row ? rowToStored(row) : null
}

export async function repoRegisterUser(input: {
  name: string
  email: string
  password: string
  role?: Role
}): Promise<AuthUser> {
  const normalized = input.email.trim().toLowerCase()
  try {
    const [row] = await getDb()
      .insert(schema.users)
      .values({
        id: randomUUID(),
        name: input.name.trim(),
        email: normalized,
        passwordHash: hashPassword(input.password),
        role: input.role ?? 'member',
        isRootAdmin: false,
      })
      .returning()
    if (!row) throw new Error('INSERT_FAILED')
    return toPublicUser(rowToStored(row))
  } catch (err) {
    const code = (err as { code?: string; cause?: { code?: string } }).code ??
      (err as { cause?: { code?: string } }).cause?.code
    if (code === '23505') {
      throw new Error('EMAIL_EXISTS')
    }
    throw err
  }
}

export async function repoListPublicUsers(): Promise<
  Array<AuthUser & { isRootAdmin: boolean }>
> {
  const rows = await getDb()
    .select()
    .from(schema.users)
    .orderBy(desc(schema.users.isRootAdmin), asc(schema.users.createdAt))
  return rows.map((row) => {
    const s = rowToStored(row)
    return {
      ...toPublicUser(s),
      isRootAdmin: s.isRootAdmin,
    }
  })
}

export async function repoUpdateUserRole(
  email: string,
  role: Role,
): Promise<AuthUser | null> {
  const normalized = email.trim().toLowerCase()
  const [row] = await getDb()
    .update(schema.users)
    .set({ role, updatedAt: new Date() })
    .where(eq(schema.users.email, normalized))
    .returning()
  return row ? toPublicUser(rowToStored(row)) : null
}
