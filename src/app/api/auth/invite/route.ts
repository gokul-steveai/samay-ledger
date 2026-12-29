import { randomUUID } from 'node:crypto'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  createSessionToken,
  hashPassword,
  setSessionCookie,
} from '@/adapters/auth/session'
import { hashVerificationToken } from '@/adapters/auth/verification'
import type { Role } from '@/core/config/rbac'
import { getDb, schema } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'
import { checkRateLimit, getClientKey } from '@/lib/rateLimit'

const AcceptInviteSchema = z.object({
  token: z.string().min(20),
  name: z.string().min(2).max(80),
  password: z.string().min(6).max(128),
})

export async function GET(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const token = new URL(request.url).searchParams.get('token')?.trim()
  if (!token || token.length < 20) {
    return NextResponse.json({ error: 'Invitation link is invalid.' }, { status: 400 })
  }

  try {
    const [row] = await getDb()
      .select({
        email: schema.organizationInvitations.email,
        role: schema.organizationInvitations.role,
        expiresAt: schema.organizationInvitations.expiresAt,
        acceptedAt: schema.organizationInvitations.acceptedAt,
        revokedAt: schema.organizationInvitations.revokedAt,
        organizationName: schema.organizations.name,
      })
      .from(schema.organizationInvitations)
      .innerJoin(
        schema.organizations,
        eq(schema.organizations.id, schema.organizationInvitations.organizationId),
      )
      .where(eq(schema.organizationInvitations.tokenHash, hashVerificationToken(token)))
      .limit(1)

    if (!row || row.acceptedAt || row.revokedAt || row.expiresAt <= new Date()) {
      return NextResponse.json(
        { error: 'Invitation link is invalid, already used, or expired.' },
        { status: 400 },
      )
    }

    return NextResponse.json({
      invitation: {
        email: row.email,
        role: row.role,
        organizationName: row.organizationName,
        expiresAt: row.expiresAt.getTime(),
      },
    })
  } catch (err) {
    console.error('[auth/invite] lookup failed:', err)
    return NextResponse.json({ error: 'Unable to validate invitation.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const rl = checkRateLimit(getClientKey(request, 'auth-accept-invite'), 10, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a minute.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    )
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  try {
    const raw: unknown = await request.json()
    const parsed = AcceptInviteSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Complete all fields (password min 6 chars).' },
        { status: 400 },
      )
    }

    const tokenHash = hashVerificationToken(parsed.data.token.trim())
    const now = new Date()

    const createdUser = await getDb().transaction(async (tx) => {
      const [invite] = await tx
        .update(schema.organizationInvitations)
        .set({ acceptedAt: now })
        .where(
          and(
            eq(schema.organizationInvitations.tokenHash, tokenHash),
            isNull(schema.organizationInvitations.acceptedAt),
            isNull(schema.organizationInvitations.revokedAt),
            gt(schema.organizationInvitations.expiresAt, now),
          ),
        )
        .returning()

      if (!invite) return null

      const [row] = await tx
        .insert(schema.users)
        .values({
          id: randomUUID(),
          organizationId: invite.organizationId,
          name: parsed.data.name.trim(),
          email: invite.email.trim().toLowerCase(),
          passwordHash: hashPassword(parsed.data.password),
          role: invite.role,
          isRootAdmin: false,
          invitedByUserId: invite.invitedByUserId,
          emailVerifiedAt: now,
        })
        .returning({
          id: schema.users.id,
          name: schema.users.name,
          email: schema.users.email,
          role: schema.users.role,
          createdAt: schema.users.createdAt,
        })

      return row ?? null
    })

    if (!createdUser) {
      return NextResponse.json(
        { error: 'Invitation link is invalid, already used, or expired.' },
        { status: 400 },
      )
    }

    const user = {
      id: createdUser.id,
      name: createdUser.name,
      email: createdUser.email,
      role: createdUser.role as Role,
      createdAt: createdUser.createdAt.getTime(),
    }
    const sessionToken = createSessionToken(user)
    const res = NextResponse.json({ ok: true, user }, { status: 201 })
    setSessionCookie(res, sessionToken, request)
    return res
  } catch (err) {
    const code =
      (err as { code?: string; cause?: { code?: string } }).code ??
      (err as { cause?: { code?: string } }).cause?.code
    if (code === '23505') {
      return NextResponse.json(
        { error: 'An account with this email already exists.' },
        { status: 409 },
      )
    }
    console.error('[auth/invite] accept failed:', err)
    return NextResponse.json({ error: 'Unable to accept invitation.' }, { status: 500 })
  }
}
