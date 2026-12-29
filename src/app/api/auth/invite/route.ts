import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  createSessionToken,
  hashPassword,
  setSessionCookie,
} from '@/adapters/auth/session'
import { hashVerificationToken } from '@/adapters/auth/verification'
import type { Role } from '@/core/config/rbac'
import { getPool, isDatabaseConfigured } from '@/lib/db'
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

  const pool = getPool()
  const res = await pool.query(
    `SELECT
       i.email, i.role, i.expires_at, i.accepted_at, i.revoked_at,
       o.name AS organization_name
     FROM organization_invitations i
     JOIN organizations o ON o.id = i.organization_id
     WHERE i.token_hash = $1
     LIMIT 1`,
    [hashVerificationToken(token)],
  )
  const row = res.rows[0]
  if (!row || row.accepted_at || row.revoked_at || new Date(row.expires_at as string) <= new Date()) {
    return NextResponse.json(
      { error: 'Invitation link is invalid, already used, or expired.' },
      { status: 400 },
    )
  }

  return NextResponse.json({
    invitation: {
      email: String(row.email),
      role: String(row.role),
      organizationName: String(row.organization_name),
      expiresAt: new Date(row.expires_at as string).getTime(),
    },
  })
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
    const pool = getPool()
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const now = new Date()

      const inviteRes = await client.query<{
        id: string
        organization_id: string
        email: string
        role: Role
        invited_by_user_id: string | null
      }>(
        `UPDATE organization_invitations
         SET accepted_at = $2
         WHERE token_hash = $1
           AND accepted_at IS NULL
           AND revoked_at IS NULL
           AND expires_at > $2
         RETURNING id, organization_id, email, role, invited_by_user_id`,
        [tokenHash, now],
      )

      const invite = inviteRes.rows[0]
      if (!invite) {
        await client.query('ROLLBACK')
        return NextResponse.json(
          { error: 'Invitation link is invalid, already used, or expired.' },
          { status: 400 },
        )
      }

      const userId = randomUUID()
      const userRes = await client.query<{
        id: string
        name: string
        email: string
        role: Role
        created_at: Date
      }>(
        `INSERT INTO users
           (id, organization_id, name, email, password_hash, role, is_root_admin, invited_by_user_id, email_verified_at)
         VALUES ($1, $2, $3, $4, $5, $6, FALSE, $7, $8)
         RETURNING id, name, email, role, created_at`,
        [
          userId,
          invite.organization_id,
          parsed.data.name.trim(),
          invite.email.trim().toLowerCase(),
          hashPassword(parsed.data.password),
          invite.role,
          invite.invited_by_user_id,
          now,
        ],
      )

      const created = userRes.rows[0]!
      await client.query('COMMIT')

      const user = {
        id: created.id,
        name: created.name,
        email: created.email,
        role: created.role,
        createdAt: new Date(created.created_at).getTime(),
      }
      const sessionToken = createSessionToken(user)
      const res = NextResponse.json({ ok: true, user }, { status: 201 })
      setSessionCookie(res, sessionToken, request)
      return res
    } catch (err) {
      await client.query('ROLLBACK')
      const code = (err as { code?: string }).code
      if (code === '23505') {
        return NextResponse.json(
          { error: 'An account with this email already exists.' },
          { status: 409 },
        )
      }
      throw err
    } finally {
      client.release()
    }
  } catch (err) {
    console.error('[auth/invite] accept failed:', err)
    return NextResponse.json({ error: 'Unable to accept invitation.' }, { status: 500 })
  }
}
