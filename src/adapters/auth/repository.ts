import { randomUUID } from 'node:crypto'
import { and, asc, desc, eq, gt, isNull } from 'drizzle-orm'
import type { Role } from '@/core/config/rbac'
import { getDb, schema } from '@/db'
import { hashPassword, type AuthUser } from './session'

export interface StoredAuthUser extends AuthUser {
  organizationId: string | null
  passwordHash: string
  isRootAdmin: boolean
  emailVerifiedAt: Date | null
}

function rowToStored(row: typeof schema.users.$inferSelect): StoredAuthUser {
  return {
    id: row.id,
    organizationId: row.organizationId,
    name: row.name,
    email: row.email,
    passwordHash: row.passwordHash,
    role: row.role as Role,
    isRootAdmin: row.isRootAdmin,
    emailVerifiedAt: row.emailVerifiedAt,
    createdAt: row.createdAt.getTime(),
  }
}

export async function findOrCreateDefaultOrganization(): Promise<string> {
  const db = getDb()
  const [existing] = await db
    .select({ id: schema.organizations.id })
    .from(schema.organizations)
    .where(eq(schema.organizations.slug, 'default'))
    .limit(1)
  if (existing) return existing.id

  const id = randomUUID()
  const [created] = await db
    .insert(schema.organizations)
    .values({
      id,
      name: process.env.DEFAULT_ORG_NAME || 'Default Organization',
      slug: 'default',
    })
    .onConflictDoNothing()
    .returning({ id: schema.organizations.id })
  if (created) {
    await db
      .insert(schema.organizationWorkPolicies)
      .values({ organizationId: created.id })
      .onConflictDoNothing()
    return created.id
  }

  const [refetched] = await db
    .select({ id: schema.organizations.id })
    .from(schema.organizations)
    .where(eq(schema.organizations.slug, 'default'))
    .limit(1)
  if (!refetched) throw new Error('DEFAULT_ORG_FAILED')
  return refetched.id
}

export async function findUserOrganizationId(userId: string): Promise<string> {
  const [row] = await getDb()
    .select({ organizationId: schema.users.organizationId })
    .from(schema.users)
    .where(eq(schema.users.id, userId))
    .limit(1)
  if (row?.organizationId) return row.organizationId
  const defaultOrgId = await findOrCreateDefaultOrganization()
  await getDb()
    .update(schema.users)
    .set({ organizationId: defaultOrgId, updatedAt: new Date() })
    .where(eq(schema.users.id, userId))
  return defaultOrgId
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

export async function findUserByEmail(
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

export async function createUser(input: {
  name: string
  email: string
  password: string
  role?: Role
  verificationTokenHash: string
  verificationExpiresAt: Date
}): Promise<AuthUser> {
  const normalized = input.email.trim().toLowerCase()
  try {
    const defaultOrgId = await findOrCreateDefaultOrganization()
    return await getDb().transaction(async (tx) => {
      const userId = randomUUID()
      const [row] = await tx
        .insert(schema.users)
        .values({
          id: userId,
          organizationId: defaultOrgId,
          name: input.name.trim(),
          email: normalized,
          passwordHash: hashPassword(input.password),
          role: input.role ?? 'member',
          isRootAdmin: false,
          emailVerifiedAt: null,
        })
        .returning()
      if (!row) throw new Error('INSERT_FAILED')

      await tx.insert(schema.organizationMemberships).values({
        organizationId: defaultOrgId,
        userId,
        role: input.role ?? 'member',
        status: 'active',
      })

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

export async function verifyEmailByTokenHash(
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

export async function replaceVerificationToken(input: {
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

export interface UserOrganizationSummary {
  id: string
  name: string
  slug: string
  role: Role
  status: string
}

export async function listUserOrganizations(
  userId: string,
): Promise<UserOrganizationSummary[]> {
  const rows = await getDb()
    .select({
      id: schema.organizations.id,
      name: schema.organizations.name,
      slug: schema.organizations.slug,
      role: schema.organizationMemberships.role,
      status: schema.organizationMemberships.status,
    })
    .from(schema.organizationMemberships)
    .innerJoin(
      schema.organizations,
      eq(schema.organizations.id, schema.organizationMemberships.organizationId),
    )
    .where(
      and(
        eq(schema.organizationMemberships.userId, userId),
        eq(schema.organizationMemberships.status, 'active'),
      ),
    )
    .orderBy(asc(schema.organizations.name))

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    role: row.role as Role,
    status: row.status,
  }))
}

export async function findMembership(organizationId: string, userId: string) {
  const [row] = await getDb()
    .select()
    .from(schema.organizationMemberships)
    .where(
      and(
        eq(schema.organizationMemberships.organizationId, organizationId),
        eq(schema.organizationMemberships.userId, userId),
        eq(schema.organizationMemberships.status, 'active'),
      ),
    )
    .limit(1)
  return row ?? null
}

export async function upsertMembership(input: {
  organizationId: string
  userId: string
  role: Role
}): Promise<void> {
  const now = new Date()
  await getDb()
    .insert(schema.organizationMemberships)
    .values({
      organizationId: input.organizationId,
      userId: input.userId,
      role: input.role,
      status: 'active',
      joinedAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [
        schema.organizationMemberships.organizationId,
        schema.organizationMemberships.userId,
      ],
      set: {
        role: input.role,
        status: 'active',
        updatedAt: now,
      },
    })
}

export async function listPublicUsers(
  organizationId?: string,
): Promise<Array<AuthUser & { isRootAdmin: boolean }>> {
  if (organizationId) {
    const rows = await getDb()
      .select({
        user: schema.users,
        membershipRole: schema.organizationMemberships.role,
      })
      .from(schema.organizationMemberships)
      .innerJoin(schema.users, eq(schema.users.id, schema.organizationMemberships.userId))
      .where(
        and(
          eq(schema.organizationMemberships.organizationId, organizationId),
          eq(schema.organizationMemberships.status, 'active'),
        ),
      )
      .orderBy(desc(schema.users.isRootAdmin), asc(schema.users.createdAt))

    return rows.map(({ user, membershipRole }) => {
      const stored = rowToStored(user)
      return {
        ...toPublicUser(stored),
        role: membershipRole as Role,
        isRootAdmin: stored.isRootAdmin,
      }
    })
  }

  const rows = await getDb()
    .select()
    .from(schema.users)
    .orderBy(desc(schema.users.isRootAdmin), asc(schema.users.createdAt))
  return rows.map((row) => {
    const stored = rowToStored(row)
    return {
      ...toPublicUser(stored),
      isRootAdmin: stored.isRootAdmin,
    }
  })
}

export async function updateUserRole(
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
