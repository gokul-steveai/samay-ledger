import { randomUUID } from 'node:crypto'
import { and, desc, eq, isNull } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { writeAuditLog } from '@/adapters/audit/logger'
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
import { getDb, schema } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'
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

  try {
    const stored = await repoFindUserByEmail(auth.user.email)
    const isSuper = isSuperAdminUser({
      email: auth.user.email,
      isRootAdmin: stored?.isRootAdmin,
    })
    const ownOrgId = await repoGetUserOrganizationId(auth.user.id)

    const baseQuery = getDb()
      .select({
        id: schema.organizationInvitations.id,
        organizationId: schema.organizationInvitations.organizationId,
        organizationName: schema.organizations.name,
        email: schema.organizationInvitations.email,
        role: schema.organizationInvitations.role,
        expiresAt: schema.organizationInvitations.expiresAt,
        acceptedAt: schema.organizationInvitations.acceptedAt,
        revokedAt: schema.organizationInvitations.revokedAt,
        createdAt: schema.organizationInvitations.createdAt,
      })
      .from(schema.organizationInvitations)
      .innerJoin(
        schema.organizations,
        eq(schema.organizations.id, schema.organizationInvitations.organizationId),
      )

    const rows = isSuper
      ? await baseQuery.orderBy(desc(schema.organizationInvitations.createdAt)).limit(200)
      : await baseQuery
          .where(eq(schema.organizationInvitations.organizationId, ownOrgId))
          .orderBy(desc(schema.organizationInvitations.createdAt))
          .limit(200)

    return NextResponse.json({
      invitations: rows.map((row) => ({
        id: row.id,
        organizationId: row.organizationId,
        organizationName: row.organizationName,
        email: row.email,
        role: row.role,
        expiresAt: row.expiresAt.getTime(),
        acceptedAt: row.acceptedAt ? row.acceptedAt.getTime() : null,
        revokedAt: row.revokedAt ? row.revokedAt.getTime() : null,
        createdAt: row.createdAt.getTime(),
      })),
    })
  } catch (err) {
    console.error('[admin/invitations] list failed:', err)
    return NextResponse.json({ error: 'Unable to load invitations.' }, { status: 500 })
  }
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
    const targetOrgId =
      isSuper && parsed.data.organizationId ? parsed.data.organizationId : ownOrgId

    const db = getDb()
    const [org] = await db
      .select({ id: schema.organizations.id, name: schema.organizations.name })
      .from(schema.organizations)
      .where(eq(schema.organizations.id, targetOrgId))
      .limit(1)

    if (!org) {
      return NextResponse.json({ error: 'Organization not found.' }, { status: 404 })
    }

    const [existingUser] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, normalizedEmail))
      .limit(1)

    if (existingUser) {
      return NextResponse.json(
        { error: 'A user with this email already exists.' },
        { status: 409 },
      )
    }

    const { rawToken, tokenHash, expiresAt } = createInvitationToken()
    const inviteId = randomUUID()
    const now = new Date()

    await db.transaction(async (tx) => {
      await tx
        .update(schema.organizationInvitations)
        .set({ revokedAt: now })
        .where(
          and(
            eq(schema.organizationInvitations.organizationId, org.id),
            eq(schema.organizationInvitations.email, normalizedEmail),
            isNull(schema.organizationInvitations.acceptedAt),
            isNull(schema.organizationInvitations.revokedAt),
          ),
        )
      await tx.insert(schema.organizationInvitations).values({
        id: inviteId,
        organizationId: org.id,
        email: normalizedEmail,
        role,
        invitedByUserId: auth.user.id,
        tokenHash,
        expiresAt,
      })
      await writeAuditLog(
        {
          organizationId: org.id,
          category: 'user',
          action: 'user.invited',
          actorUserId: auth.user.id,
          entityType: 'invitation',
          entityId: inviteId,
          summary: `Invited ${normalizedEmail} as ${role}`,
          metadata: { email: normalizedEmail, role },
          createdAt: now,
        },
        tx,
      )
    })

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

  try {
    const stored = await repoFindUserByEmail(auth.user.email)
    const isSuper = isSuperAdminUser({
      email: auth.user.email,
      isRootAdmin: stored?.isRootAdmin,
    })
    const ownOrgId = await repoGetUserOrganizationId(auth.user.id)

    const conditions = [
      eq(schema.organizationInvitations.id, id),
      isNull(schema.organizationInvitations.acceptedAt),
      isNull(schema.organizationInvitations.revokedAt),
    ]
    if (!isSuper) {
      conditions.push(eq(schema.organizationInvitations.organizationId, ownOrgId))
    }

    const [revoked] = await getDb()
      .update(schema.organizationInvitations)
      .set({ revokedAt: new Date() })
      .where(and(...conditions))
      .returning({ id: schema.organizationInvitations.id })

    if (!revoked) {
      return NextResponse.json({ error: 'Pending invitation not found.' }, { status: 404 })
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[admin/invitations] delete failed:', err)
    return NextResponse.json({ error: 'Unable to revoke invitation.' }, { status: 500 })
  }
}
