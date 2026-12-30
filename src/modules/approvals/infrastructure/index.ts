import { randomUUID } from 'node:crypto'
import { and, desc, eq } from 'drizzle-orm'
import { writeAuditLog } from '@/adapters/audit/logger'
import { getDb, schema } from '@/db'
import { getTenantId, withTenantTransaction } from '@/lib/tenantContext'
import type { RegularizationItem, RegularizationStatus } from '../domain'

export async function listRegularizations(options: {
  onlyUserId?: string
}): Promise<RegularizationItem[]> {
  const organizationId = getTenantId()
  const conditions = [eq(schema.attendanceRegularizations.organizationId, organizationId)]
  if (options.onlyUserId) {
    conditions.push(eq(schema.attendanceRegularizations.userId, options.onlyUserId))
  }

  const rows = await getDb()
    .select({
      id: schema.attendanceRegularizations.id,
      userId: schema.attendanceRegularizations.userId,
      employeeName: schema.users.name,
      employeeEmail: schema.users.email,
      workDate: schema.attendanceRegularizations.workDate,
      requestedCheckIn: schema.attendanceRegularizations.requestedCheckIn,
      requestedCheckOut: schema.attendanceRegularizations.requestedCheckOut,
      reason: schema.attendanceRegularizations.reason,
      status: schema.attendanceRegularizations.status,
      reviewNote: schema.attendanceRegularizations.reviewNote,
      reviewedAt: schema.attendanceRegularizations.reviewedAt,
      createdAt: schema.attendanceRegularizations.createdAt,
    })
    .from(schema.attendanceRegularizations)
    .innerJoin(schema.users, eq(schema.users.id, schema.attendanceRegularizations.userId))
    .where(and(...conditions))
    .orderBy(desc(schema.attendanceRegularizations.createdAt))
    .limit(100)

  return rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    employeeName: row.employeeName,
    employeeEmail: row.employeeEmail,
    workDate: row.workDate,
    requestedCheckIn: row.requestedCheckIn,
    requestedCheckOut: row.requestedCheckOut,
    reason: row.reason,
    status: row.status as RegularizationStatus,
    reviewNote: row.reviewNote,
    reviewedAt: row.reviewedAt ? row.reviewedAt.getTime() : null,
    createdAt: row.createdAt.getTime(),
  }))
}

export async function createRegularization(input: {
  userId: string
  workDate: string
  requestedCheckIn: string
  requestedCheckOut: string
  reason: string
}): Promise<string> {
  const organizationId = getTenantId()
  const id = randomUUID()
  const now = new Date()

  await withTenantTransaction(async (tx) => {
    await tx.insert(schema.attendanceRegularizations).values({
      id,
      organizationId,
      userId: input.userId,
      workDate: input.workDate,
      requestedCheckIn: input.requestedCheckIn,
      requestedCheckOut: input.requestedCheckOut,
      reason: input.reason,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    })
    await writeAuditLog(
      {
        organizationId,
        category: 'timesheet',
        action: 'attendance.regularization_requested',
        actorUserId: input.userId,
        targetUserId: input.userId,
        entityType: 'attendance_regularization',
        entityId: id,
        summary: `Requested attendance regularization for ${input.workDate}`,
        metadata: {
          workDate: input.workDate,
          requestedCheckIn: input.requestedCheckIn,
          requestedCheckOut: input.requestedCheckOut,
        },
        createdAt: now,
      },
      tx,
    )
  })

  return id
}

export async function reviewRegularization(input: {
  id: string
  status: 'approved' | 'rejected'
  reviewNote: string
  actorUserId: string
}): Promise<{ ok: true } | { ok: false; error: string; status: 404 }> {
  const organizationId = getTenantId()
  const now = new Date()

  return withTenantTransaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: schema.attendanceRegularizations.id,
        userId: schema.attendanceRegularizations.userId,
        workDate: schema.attendanceRegularizations.workDate,
      })
      .from(schema.attendanceRegularizations)
      .where(
        and(
          eq(schema.attendanceRegularizations.id, input.id),
          eq(schema.attendanceRegularizations.organizationId, organizationId),
        ),
      )
      .limit(1)

    if (!existing) {
      return { ok: false as const, error: 'Regularization request not found.', status: 404 as const }
    }

    await tx
      .update(schema.attendanceRegularizations)
      .set({
        status: input.status,
        reviewNote: input.reviewNote,
        reviewedByUserId: input.actorUserId,
        reviewedAt: now,
        updatedAt: now,
      })
      .where(eq(schema.attendanceRegularizations.id, existing.id))

    await writeAuditLog(
      {
        organizationId,
        category: 'timesheet',
        action: `attendance.regularization_${input.status}`,
        actorUserId: input.actorUserId,
        targetUserId: existing.userId,
        entityType: 'attendance_regularization',
        entityId: existing.id,
        summary: `${input.status === 'approved' ? 'Approved' : 'Rejected'} regularization for ${existing.workDate}`,
        metadata: { workDate: existing.workDate, reviewNote: input.reviewNote },
        createdAt: now,
      },
      tx,
    )

    return { ok: true as const }
  })
}
