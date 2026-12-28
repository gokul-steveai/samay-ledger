import { randomUUID } from 'node:crypto'
import type { Role } from '@/core/config/rbac'
import { isDatabaseConfigured, getPool } from '@/lib/db'
import {
  findUserByEmail as memFindUser,
  hashPassword,
  listPublicUsers as memListUsers,
  registerUser as memRegisterUser,
  toPublicUser,
  updateUserRole as memUpdateRole,
  type AuthUser,
} from './session'

export interface StoredAuthUser extends AuthUser {
  passwordHash: string
  isRootAdmin?: boolean
}

interface DbUserRow {
  id: string
  name: string
  email: string
  password_hash: string
  role: Role
  is_root_admin: boolean
  created_at: Date | string
}

function rowToStored(row: DbUserRow): StoredAuthUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    isRootAdmin: row.is_root_admin,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.getTime()
        : new Date(row.created_at).getTime(),
  }
}

export async function repoFindUserByEmail(
  email: string,
): Promise<StoredAuthUser | null> {
  const normalized = email.trim().toLowerCase()
  if (!isDatabaseConfigured()) {
    const found = memFindUser(normalized)
    return found ? { ...found } : null
  }
  const pool = getPool()
  const res = await pool.query<DbUserRow>(
    `SELECT id, name, email, password_hash, role, is_root_admin, created_at
     FROM users WHERE email = $1 LIMIT 1`,
    [normalized],
  )
  const row = res.rows[0]
  return row ? rowToStored(row) : null
}

export async function repoRegisterUser(input: {
  name: string
  email: string
  password: string
  role?: Role
}): Promise<AuthUser> {
  const normalized = input.email.trim().toLowerCase()
  if (!isDatabaseConfigured()) {
    return memRegisterUser(input)
  }
  const pool = getPool()
  const id = randomUUID()
  const passwordHash = hashPassword(input.password)
  const role: Role = input.role ?? 'member'
  try {
    const res = await pool.query<DbUserRow>(
      `INSERT INTO users (id, name, email, password_hash, role, is_root_admin)
       VALUES ($1, $2, $3, $4, $5, FALSE)
       RETURNING id, name, email, password_hash, role, is_root_admin, created_at`,
      [id, input.name.trim(), normalized, passwordHash, role],
    )
    const row = res.rows[0]
    if (!row) throw new Error('INSERT_FAILED')
    const stored = rowToStored(row)
    return {
      id: stored.id,
      name: stored.name,
      email: stored.email,
      role: stored.role,
      createdAt: stored.createdAt,
    }
  } catch (err) {
    const code = (err as { code?: string }).code
    if (code === '23505') {
      throw new Error('EMAIL_EXISTS')
    }
    throw err
  }
}

export async function repoListPublicUsers(): Promise<
  Array<AuthUser & { isRootAdmin?: boolean }>
> {
  if (!isDatabaseConfigured()) {
    return memListUsers()
  }
  const pool = getPool()
  const res = await pool.query<DbUserRow>(
    `SELECT id, name, email, password_hash, role, is_root_admin, created_at
     FROM users ORDER BY is_root_admin DESC, created_at ASC`,
  )
  return res.rows.map((r) => {
    const s = rowToStored(r)
    return {
      id: s.id,
      name: s.name,
      email: s.email,
      role: s.role,
      isRootAdmin: s.isRootAdmin,
      createdAt: s.createdAt,
    }
  })
}

export async function repoUpdateUserRole(
  email: string,
  role: Role,
): Promise<AuthUser | null> {
  const normalized = email.trim().toLowerCase()
  if (!isDatabaseConfigured()) {
    return memUpdateRole(normalized, role)
  }
  const pool = getPool()
  const res = await pool.query<DbUserRow>(
    `UPDATE users SET role = $2, updated_at = NOW()
     WHERE email = $1
     RETURNING id, name, email, password_hash, role, is_root_admin, created_at`,
    [normalized, role],
  )
  const row = res.rows[0]
  if (!row) return null
  const stored = rowToStored(row)
  return {
    id: stored.id,
    name: stored.name,
    email: stored.email,
    role: stored.role,
    createdAt: stored.createdAt,
  }
}

export { toPublicUser }
