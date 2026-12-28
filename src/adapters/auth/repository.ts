import { randomUUID } from 'node:crypto'
import { and, asc, desc, eq, gt, isNull } from 'drizzle-orm'
import type { Role } from '@/core/config/rbac'
import { getDb, schema } from '@/db'
import { hashPassword, type AuthUser } from './session'

export interface StoredAuthUser extends AuthUser {
  passwordHash: string
  isRootAdmin: boolean
  emailVerifiedAt: Date | null
}

function rowToStored(row: typeof schema.users.$inferSelect): StoredAuthUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.passwordHash,
    role: row.role as Role,
    isRootAdmin: row.isRootAdmin,
    emailVerifiedAt: row.emailVerifiedAt,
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
  verificationTokenHash: string
  verificationExpiresAt: Date
}): Promise<AuthUser> {
  const normalized = input.email.trim().toLowerCase()
  try {
    return await getDb().transaction(async (tx) => {
      const userId = randomUUID()
      const [row] = await tx
        .insert(schema.users)
        .values({
          id: userId,
          name: input.name.trim(),
          email: normalized,
          passwordHash: hashPassword(input.password),
          role: input.role ?? 'member',
          isRootAdmin: false,
          emailVerifiedAt: null,
        })
        .returning()
      if (!row) throw new Error('INSERT_FAILED')

      await tx.insert(schema.emailVerificationTokens).values({
        id: randomUUID(),
        userId,
        tokenHash: input.verificationTokenHash,
        expiresAt: input.verificationExpiresAt,
      })

      return toPublicUser(rowToStored(row))
    })
  } catch (err) {
    const code = (err as { code?: string; cause?: { code?: string } }).code ??
      (err as { cause?: { code?: string } }).cause?.code
    if (code === '23505') {
      throw new Error('EMAIL_EXISTS')
    }
    throw err
  }
}

export async function repoVerifyEmailByTokenHash(
  tokenHash: string,
): Promise<AuthUser | null> {
  const now = new Date()
  return getDb().transaction(async (tx) => {
    const [consumedToken] = await tx
      .update(schema.emailVerificationTokens)
      .set({ consumedAt: now })
      .where(
        and(
          eq(schema.emailVerificationTokens.tokenHash, tokenHash),
          gt(schema.emailVerificationTokens.expiresAt, now),
          isNull(schema.emailVerificationTokens.consumedAt),
        ),
      )
      .returning()

    if (!consumedToken) return null

    // Invalidate any other open verification tokens for the same user
    await tx
      .update(schema.emailVerificationTokens)
      .set({ consumedAt: now })
      .where(
        and(
          eq(schema.emailVerificationTokens.userId, consumedToken.userId),
          isNull(schema.emailVerificationTokens.consumedAt),
        ),
      )

    const [userRow] = await tx
      .update(schema.users)
      .set({
        emailVerifiedAt: now,
        updatedAt: now,
      })
      .where(eq(schema.users.id, consumedToken.userId))
      .returning()

    return userRow ? toPublicUser(rowToStored(userRow)) : null
  })
}

export async function repoSetVerificationToken(input: {
  email: string
  tokenHash: string
  expiresAt: Date
}): Promise<StoredAuthUser | null> {
  const normalized = input.email.trim().toLowerCase()
  const now = new Date()

  return getDb().transaction(async (tx) => {
    const [userRow] = await tx
      .select()
      .from(schema.users)
      .where(and(eq(schema.users.email, normalized), isNull(schema.users.emailVerifiedAt)))
      .limit(1)

    if (!userRow) return null

    // Mark previous unconsumed tokens as consumed before issuing a new one
    await tx
      .update(schema.emailVerificationTokens)
      .set({ consumedAt: now })
      .where(
        and(
          eq(schema.emailVerificationTokens.userId, userRow.id),
          isNull(schema.emailVerificationTokens.consumedAt),
        ),
      )

    await tx.insert(schema.emailVerificationTokens).values({
      id: randomUUID(),
      userId: userRow.id,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
    })

    return rowToStored(userRow)
  })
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
