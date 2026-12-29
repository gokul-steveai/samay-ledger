import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/adapters/auth/guards'
import {
  createInvitationToken,
  sendInvitationEmail,
} from '@/adapters/auth/invitations'
import {
  repoFindUserByEmail,
  repoGetUserOrganizationId,
} from '@/adapters/auth/repository'
import { RoleSchema } from '@/adapters/auth/session'
import { isAdminRole, isSuperAdminUser } from '@/core/config/rbac'
import { getPool, isDatabaseConfigured } from '@/lib/db'
import { checkRateLimit, getClientKey } from '@/lib/rateLimit'

const CreateInviteSchema = z.object({
  email: z.email(),
  role: RoleSchema.default('member'),
  organizationId: z.string().min(1).optional(),
})

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const auth = await requirePermission('members:manage')
  if ('error' in auth) return auth.error

  const stored = await repoFindUserByEmail(auth.user.email)
  const isSuper = isSuperAdminUser({
    email: auth.user.email,
    isRootAdmin: stored?.isRootAdmin,
  })
  const ownOrgId = await repoGetUserOrganizationId(auth.user.id)

  const pool = getPool()
  const res = isSuper
    ? await pool.query(
        `SELECT
           i.id, i.organization_id, o.name AS organization_name,
           i.email, i.role, i.expires_at, i.accepted_at, i.revoked_at, i.created_at
         FROM organization_invitations i
         JOIN organizations o ON o.id = i.organization_id
         ORDER BY i.created_at DESC
         LIMIT 200`,
      )
    : await pool.query(
        `SELECT
           i.id, i.organization_id, o.name AS organization_name,
           i.email, i.role, i.expires_at, i.accepted_at, i.revoked_at, i.created_at
         FROM organization_invitations i
         JOIN organizations o ON o.id = i.organization_id
         WHERE i.organization_id = $1
         ORDER BY i.created_at DESC
         LIMIT 200`,
        [ownOrgId],
      )

  return NextResponse.json({
    invitations: res.rows.map((r) => ({
      id: String(r.id),
      organizationId: String(r.organization_id),
      organizationName: String(r.organization_name),
      email: String(r.email),
      role: String(r.role),
      expiresAt: new Date(r.expires_at as string).getTime(),
      acceptedAt: r.accepted_at ? new Date(r.accepted_at as string).getTime() : null,
      revokedAt: r.revoked_at ? new Date(r.revoked_at as string).getTime() : null,
      createdAt: new Date(r.created_at as string).getTime(),
    })),
  })
}

export async function POST(request: Request) {
  const rl = checkRateLimit(getClientKey(request, 'admin-invite'), 20, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many invitations sent. Please wait a minute.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    )
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const auth = await requirePermission('members:manage')
  if ('error' in auth) return auth.error

  try {
    const raw: unknown = await request.json()
    const parsed = CreateInviteSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid invitation payload.' },
        { status: 400 },
      )
    }

    const normalizedEmail = parsed.data.email.trim().toLowerCase()
    const role = parsed.data.role

    if (role === 'admin' && !isAdminRole(auth.user.role)) {
      return NextResponse.json(
        { error: 'Only an Admin can invite another Admin.' },
        { status: 403 },
      )
    }
    if (role === 'owner' && auth.user.role !== 'owner') {
      return NextResponse.json(
        { error: 'Only an Owner can invite an Owner.' },
        { status: 403 },
      )
    }

    const stored = await repoFindUserByEmail(auth.user.email)
    const isSuper = isSuperAdminUser({
      email: auth.user.email,
      isRootAdmin: stored?.isRootAdmin,
    })
    const ownOrgId = await repoGetUserOrganizationId(auth.user.id)
    const targetOrgId = isSuper && parsed.data.organizationId
      ? parsed.data.organizationId
      : ownOrgId

    const pool = getPool()
    const orgRes = await pool.query<{ id: string; name: string }>(
      `SELECT id, name FROM organizations WHERE id = $1 LIMIT 1`,
      [targetOrgId],
    )
    const org = orgRes.rows[0]
    if (!org) {
      return NextResponse.json({ error: 'Organization not found.' }, { status: 404 })
    }

    const existingUser = await pool.query(
      `SELECT id FROM users WHERE email = $1 LIMIT 1`,
      [normalizedEmail],
    )
    if (existingUser.rowCount && existingUser.rowCount > 0) {
      return NextResponse.json(
        { error: 'A user with this email already exists.' },
        { status: 409 },
      )
    }

    const { rawToken, tokenHash, expiresAt } = createInvitationToken()
    const inviteId = randomUUID()
    const now = new Date()

    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(
        `UPDATE organization_invitations
         SET revoked_at = $3
         WHERE organization_id = $1 AND email = $2 AND accepted_at IS NULL AND revoked_at IS NULL`,
        [org.id, normalizedEmail, now],
      )
      await client.query(
        `INSERT INTO organization_invitations
           (id, organization_id, email, role, invited_by_user_id, token_hash, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [inviteId, org.id, normalizedEmail, role, auth.user.id, tokenHash, expiresAt],
      )
      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }

    const delivery = await sendInvitationEmail({
      request,
      to: normalizedEmail,
      organizationName: org.name,
      inviterName: auth.user.name,
      role,
      rawToken,
    })

    return NextResponse.json(
      {
        ok: true,
        id: inviteId,
        email: normalizedEmail,
        organizationName: org.name,
        message:
          delivery.status === 'sent'
            ? `Invitation sent to ${normalizedEmail}.`
            : delivery.status === 'preview'
              ? 'Invitation created (SMTP preview mode).'
              : 'Invitation created, but email delivery failed.',
        ...(delivery.previewUrl ? { previewUrl: delivery.previewUrl } : {}),
      },
      { status: 201 },
    )
  } catch (err) {
    console.error('[admin/invitations] create failed:', err)
    return NextResponse.json({ error: 'Unable to create invitation.' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const auth = await requirePermission('members:manage')
  if ('error' in auth) return auth.error

  const id = new URL(request.url).searchParams.get('id')?.trim()
  if (!id) {
    return NextResponse.json({ error: 'Invitation id is required.' }, { status: 400 })
  }

  const stored = await repoFindUserByEmail(auth.user.email)
  const isSuper = isSuperAdminUser({
    email: auth.user.email,
    isRootAdmin: stored?.isRootAdmin,
  })
  const ownOrgId = await repoGetUserOrganizationId(auth.user.id)

  const pool = getPool()
  const res = isSuper
    ? await pool.query(
        `UPDATE organization_invitations
         SET revoked_at = NOW()
         WHERE id = $1 AND accepted_at IS NULL AND revoked_at IS NULL`,
        [id],
      )
    : await pool.query(
        `UPDATE organization_invitations
         SET revoked_at = NOW()
         WHERE id = $1 AND organization_id = $2 AND accepted_at IS NULL AND revoked_at IS NULL`,
        [id, ownOrgId],
      )

  if (!res.rowCount) {
    return NextResponse.json(
      { error: 'Pending invitation not found.' },
      { status: 404 },
    )
  }
  return NextResponse.json({ ok: true })
}
