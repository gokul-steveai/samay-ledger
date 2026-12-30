import { randomUUID } from 'node:crypto'
import { and, desc, eq, isNull } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { writeAuditLog } from '@/adapters/audit/logger'
import {
  createInvitationToken,
  sendInvitationEmail,
} from '@/adapters/auth/invitations'
import { RoleSchema } from '@/adapters/auth/session'
import { isAdminRole } from '@/core/config/rbac'
import { getDb, schema } from '@/db'
import { checkRateLimit, getClientKey } from '@/lib/rateLimit'
import { withTenantRoute, withTenantTransaction } from '@/lib/tenantContext'

const CreateInviteSchema = z.object({
  email: z.email(),
  role: RoleSchema.default('member'),
  organizationId: z.string().min(1).optional(),
})

export async function GET() {
  return withTenantRoute('members:manage', async (context) => {
    try {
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

      const rows = context.isSuperAdmin
        ? await baseQuery.orderBy(desc(schema.organizationInvitations.createdAt)).limit(200)
        : await baseQuery
            .where(eq(schema.organizationInvitations.organizationId, context.organizationId))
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
    } catch (error) {
      console.error('[admin/invitations] list failed:', error)
      return NextResponse.json({ error: 'Unable to load invitations.' }, { status: 500 })
    }
  })
}

export async function POST(request: Request) {
  const rateLimit = checkRateLimit(getClientKey(request, 'admin-invite'), 20, 60_000)
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: 'Too many invitations sent. Please wait a minute.' },
      { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSec) } },
    )
  }

  return withTenantRoute('members:manage', async (context) => {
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

      if (role === 'admin' && !isAdminRole(context.role)) {
        return NextResponse.json(
          { error: 'Only an Admin can invite another Admin.' },
          { status: 403 },
        )
      }
      if (role === 'owner' && context.role !== 'owner') {
        return NextResponse.json(
          { error: 'Only an Owner can invite an Owner.' },
          { status: 403 },
        )
      }

      const targetOrgId =
        context.isSuperAdmin && parsed.data.organizationId
          ? parsed.data.organizationId
          : context.organizationId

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
        const [existingMembership] = await db
          .select({ organizationId: schema.organizationMemberships.organizationId })
          .from(schema.organizationMemberships)
          .where(
            and(
              eq(schema.organizationMemberships.organizationId, org.id),
              eq(schema.organizationMemberships.userId, existingUser.id),
              eq(schema.organizationMemberships.status, 'active'),
            ),
          )
          .limit(1)

        if (existingMembership) {
          return NextResponse.json(
            { error: 'This user is already a member of this organization.' },
            { status: 409 },
          )
        }
      }

      const { rawToken, tokenHash, expiresAt } = createInvitationToken()
      const inviteId = randomUUID()
      const now = new Date()

      const persistInvite = async (
        tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0],
      ) => {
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
          invitedByUserId: context.userId,
          tokenHash,
          expiresAt,
        })
        await writeAuditLog(
          {
            organizationId: org.id,
            category: 'user',
            action: 'user.invited',
            actorUserId: context.userId,
            entityType: 'invitation',
            entityId: inviteId,
            summary: `Invited ${normalizedEmail} as ${role}`,
            metadata: { email: normalizedEmail, role },
            createdAt: now,
          },
          tx,
        )
      }

      if (org.id === context.organizationId) {
        await withTenantTransaction(persistInvite)
      } else {
        await db.transaction(persistInvite)
      }

      const delivery = await sendInvitationEmail({
        request,
        to: normalizedEmail,
        organizationName: org.name,
        inviterName: context.name,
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
    } catch (error) {
      console.error('[admin/invitations] create failed:', error)
      return NextResponse.json({ error: 'Unable to create invitation.' }, { status: 500 })
    }
  })
}

export async function DELETE(request: Request) {
  return withTenantRoute('members:manage', async (context) => {
    const id = new URL(request.url).searchParams.get('id')?.trim()
    if (!id) {
      return NextResponse.json({ error: 'Invitation id is required.' }, { status: 400 })
    }

    try {
      const conditions = [
        eq(schema.organizationInvitations.id, id),
        isNull(schema.organizationInvitations.acceptedAt),
        isNull(schema.organizationInvitations.revokedAt),
      ]
      if (!context.isSuperAdmin) {
        conditions.push(eq(schema.organizationInvitations.organizationId, context.organizationId))
      }

      const now = new Date()
      const revoked = await withTenantTransaction(async (tx) => {
        const [updated] = await tx
          .update(schema.organizationInvitations)
          .set({ revokedAt: now })
          .where(and(...conditions))
          .returning({
            id: schema.organizationInvitations.id,
            organizationId: schema.organizationInvitations.organizationId,
            email: schema.organizationInvitations.email,
          })

        if (!updated) return null

        await writeAuditLog(
          {
            organizationId: updated.organizationId,
            category: 'user',
            action: 'user.invite_revoked',
            actorUserId: context.userId,
            entityType: 'invitation',
            entityId: updated.id,
            summary: `Revoked invitation for ${updated.email}`,
            metadata: { email: updated.email },
            createdAt: now,
          },
          tx,
        )

        return updated
      })

      if (!revoked) {
        return NextResponse.json({ error: 'Pending invitation not found.' }, { status: 404 })
      }
      return NextResponse.json({ ok: true })
    } catch (error) {
      console.error('[admin/invitations] delete failed:', error)
      return NextResponse.json({ error: 'Unable to revoke invitation.' }, { status: 500 })
    }
  })
}
