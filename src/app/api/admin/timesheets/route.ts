import { randomUUID } from 'node:crypto'
import { and, desc, eq, gte, lte } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requirePermission } from '@/adapters/auth/guards'
import { repoGetUserOrganizationId } from '@/adapters/auth/repository'
import { getDb, schema } from '@/db'
import { isDatabaseConfigured } from '@/lib/db'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

const CreateSessionSchema = z.object({
  userId: z.string().min(1),
  workDate: z.string().regex(DATE_RE),
  durationMinutes: z.number().finite().min(1).max(1440),
  title: z.string().min(1).max(200),
  category: z.string().min(1).max(60).default('Engineering'),
  billable: z.boolean().default(false),
  notes: z.string().max(1000).default(''),
})

const UpdateSessionSchema = z.object({
  id: z.string().min(1),
  workDate: z.string().regex(DATE_RE).optional(),
  durationMinutes: z.number().finite().min(0).max(1440).optional(),
  title: z.string().min(1).max(200).optional(),
  category: z.string().min(1).max(60).optional(),
  billable: z.boolean().optional(),
  notes: z.string().max(1000).optional(),
})

export async function GET(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const auth = await requirePermission('members:manage')
  if ('error' in auth) return auth.error

  const orgId = await repoGetUserOrganizationId(auth.user.id)
  const url = new URL(request.url)
  const userId = url.searchParams.get('userId')?.trim() || null
  const from = url.searchParams.get('from')?.trim() || null
  const to = url.searchParams.get('to')?.trim() || null

  const db = getDb()
  const conditions = [eq(schema.users.organizationId, orgId)]
  if (userId) conditions.push(eq(schema.timeSessions.userId, userId))
  if (from && DATE_RE.test(from)) conditions.push(gte(schema.timeSessions.workDate, from))
  if (to && DATE_RE.test(to)) conditions.push(lte(schema.timeSessions.workDate, to))

  const rows = await db
    .select({
      id: schema.timeSessions.id,
      userId: schema.timeSessions.userId,
      employeeName: schema.users.name,
      employeeEmail: schema.users.email,
      workDate: schema.timeSessions.workDate,
      startAt: schema.timeSessions.startAt,
      endAt: schema.timeSessions.endAt,
      durationMinutes: schema.timeSessions.durationMinutes,
      title: schema.timeSessions.title,
      category: schema.timeSessions.category,
      source: schema.timeSessions.source,
      billable: schema.timeSessions.billable,
      notes: schema.timeSessions.notes,
    })
    .from(schema.timeSessions)
    .innerJoin(schema.users, eq(schema.timeSessions.userId, schema.users.id))
    .where(and(...conditions))
    .orderBy(desc(schema.timeSessions.workDate), desc(schema.timeSessions.startAt))
    .limit(200)

  const employees = await db
    .select({
      id: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
    })
    .from(schema.users)
    .where(eq(schema.users.organizationId, orgId))

  return NextResponse.json({
    employees,
    sessions: rows.map((row) => ({
      ...row,
      startAt: row.startAt.getTime(),
      endAt: row.endAt ? row.endAt.getTime() : null,
      durationMinutes: Number(row.durationMinutes),
    })),
  })
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const auth = await requirePermission('members:manage')
  if ('error' in auth) return auth.error

  const raw: unknown = await request.json()
  const parsed = CreateSessionSchema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid timesheet entry.' },
      { status: 400 },
    )
  }

  const orgId = await repoGetUserOrganizationId(auth.user.id)
  const db = getDb()
  const [targetUser] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(
      and(
        eq(schema.users.id, parsed.data.userId),
        eq(schema.users.organizationId, orgId),
      ),
    )
    .limit(1)

  if (!targetUser) {
    return NextResponse.json({ error: 'Employee not found in organization.' }, { status: 404 })
  }

  const startAt = new Date(`${parsed.data.workDate}T09:00:00.000Z`)
  const endAt = new Date(startAt.getTime() + parsed.data.durationMinutes * 60_000)

  const [created] = await db
    .insert(schema.timeSessions)
    .values({
      id: randomUUID(),
      userId: parsed.data.userId,
      workDate: parsed.data.workDate,
      startAt,
      endAt,
      durationMinutes: parsed.data.durationMinutes,
      title: parsed.data.title.trim(),
      category: parsed.data.category.trim(),
      tags: [],
      source: 'manual',
      billable: parsed.data.billable,
      notes: parsed.data.notes,
    })
    .returning()

  return NextResponse.json({ ok: true, id: created?.id }, { status: 201 })
}

export async function PATCH(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'PostgreSQL is not configured (set DATABASE_URL).' },
      { status: 503 },
    )
  }

  const auth = await requirePermission('members:manage')
  if ('error' in auth) return auth.error

  const raw: unknown = await request.json()
  const parsed = UpdateSessionSchema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' },
      { status: 400 },
    )
  }

  const orgId = await repoGetUserOrganizationId(auth.user.id)
  const db = getDb()
  const [existing] = await db
    .select({ id: schema.timeSessions.id })
    .from(schema.timeSessions)
    .innerJoin(schema.users, eq(schema.timeSessions.userId, schema.users.id))
    .where(
      and(
        eq(schema.timeSessions.id, parsed.data.id),
        eq(schema.users.organizationId, orgId),
      ),
    )
    .limit(1)

  if (!existing) {
    return NextResponse.json({ error: 'Timesheet entry not found.' }, { status: 404 })
  }

  await db
    .update(schema.timeSessions)
    .set({
      ...(parsed.data.workDate !== undefined ? { workDate: parsed.data.workDate } : {}),
      ...(parsed.data.durationMinutes !== undefined
        ? { durationMinutes: parsed.data.durationMinutes }
        : {}),
      ...(parsed.data.title !== undefined ? { title: parsed.data.title.trim() } : {}),
      ...(parsed.data.category !== undefined ? { category: parsed.data.category.trim() } : {}),
      ...(parsed.data.billable !== undefined ? { billable: parsed.data.billable } : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      updatedAt: new Date(),
    })
    .where(eq(schema.timeSessions.id, parsed.data.id))

  return NextResponse.json({ ok: true })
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
    return NextResponse.json({ error: 'Session id is required.' }, { status: 400 })
  }

  const orgId = await repoGetUserOrganizationId(auth.user.id)
  const db = getDb()
  const [existing] = await db
    .select({ id: schema.timeSessions.id })
    .from(schema.timeSessions)
    .innerJoin(schema.users, eq(schema.timeSessions.userId, schema.users.id))
    .where(
      and(
        eq(schema.timeSessions.id, id),
        eq(schema.users.organizationId, orgId),
      ),
    )
    .limit(1)

  if (!existing) {
    return NextResponse.json({ error: 'Timesheet entry not found.' }, { status: 404 })
  }

  await db.delete(schema.timeSessions).where(eq(schema.timeSessions.id, id))
  return NextResponse.json({ ok: true })
}
