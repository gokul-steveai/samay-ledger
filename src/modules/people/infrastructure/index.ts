import { randomUUID } from 'node:crypto'
import { and, asc, desc, eq } from 'drizzle-orm'
import { writeAuditLog } from '@/adapters/audit/logger'
import { getDb, schema } from '@/db'
import { getTenantId, withTenantTransaction } from '@/lib/tenantContext'
import type {
  AnnouncementCategory,
  AnnouncementItem,
  DepartmentRecord,
  EmployeeDirectoryItem,
  EmploymentStatus,
  EmploymentType,
} from '../domain'

export async function listTenantDepartments(): Promise<DepartmentRecord[]> {
  const organizationId = getTenantId()
  const db = getDb()

  const [deptRows, profileRows] = await Promise.all([
    db
      .select({
        id: schema.departments.id,
        organizationId: schema.departments.organizationId,
        name: schema.departments.name,
        code: schema.departments.code,
        leadUserId: schema.departments.leadUserId,
        createdAt: schema.departments.createdAt,
      })
      .from(schema.departments)
      .where(eq(schema.departments.organizationId, organizationId))
      .orderBy(asc(schema.departments.name)),
    db
      .select({ departmentId: schema.employeeProfiles.departmentId })
      .from(schema.employeeProfiles)
      .where(eq(schema.employeeProfiles.organizationId, organizationId)),
  ])

  const counts = new Map<string, number>()
  for (const row of profileRows) {
    if (!row.departmentId) continue
    counts.set(row.departmentId, (counts.get(row.departmentId) ?? 0) + 1)
  }

  return deptRows.map((row) => ({
    id: row.id,
    organizationId: row.organizationId,
    name: row.name,
    code: row.code,
    leadUserId: row.leadUserId,
    memberCount: counts.get(row.id) ?? 0,
    createdAt: row.createdAt.getTime(),
  }))
}

export async function createTenantDepartment(input: {
  name: string
  code: string
  leadUserId: string | null
  actorUserId: string
}): Promise<DepartmentRecord> {
  const organizationId = getTenantId()
  const id = randomUUID()
  const now = new Date()

  await withTenantTransaction(async (tx) => {
    await tx.insert(schema.departments).values({
      id,
      organizationId,
      name: input.name,
      code: input.code,
      leadUserId: input.leadUserId,
      createdAt: now,
      updatedAt: now,
    })
    await writeAuditLog(
      {
        organizationId,
        category: 'organization',
        action: 'department.created',
        actorUserId: input.actorUserId,
        entityType: 'department',
        entityId: id,
        summary: `Created department ${input.name}`,
        metadata: { name: input.name, code: input.code },
        createdAt: now,
      },
      tx,
    )
  })

  return {
    id,
    organizationId,
    name: input.name,
    code: input.code,
    leadUserId: input.leadUserId,
    memberCount: 0,
    createdAt: now.getTime(),
  }
}

export async function updateDepartment(input: {
  id: string
  name: string
  code: string
  leadUserId: string | null
  actorUserId: string
}): Promise<DepartmentRecord | null> {
  const organizationId = getTenantId()
  const now = new Date()

  return withTenantTransaction(async (tx) => {
    if (input.leadUserId) {
      const [leadUser] = await tx
        .select({ id: schema.users.id })
        .from(schema.organizationMemberships)
        .innerJoin(schema.users, eq(schema.users.id, schema.organizationMemberships.userId))
        .where(
          and(
            eq(schema.organizationMemberships.organizationId, organizationId),
            eq(schema.organizationMemberships.userId, input.leadUserId),
            eq(schema.organizationMemberships.status, 'active'),
          ),
        )
        .limit(1)
      if (!leadUser) return null
    }

    const [updated] = await tx
      .update(schema.departments)
      .set({
        name: input.name,
        code: input.code,
        leadUserId: input.leadUserId,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.departments.id, input.id),
          eq(schema.departments.organizationId, organizationId),
        ),
      )
      .returning()

    if (!updated) return null

    const members = await tx
      .select({ userId: schema.employeeProfiles.userId })
      .from(schema.employeeProfiles)
      .where(
        and(
          eq(schema.employeeProfiles.organizationId, organizationId),
          eq(schema.employeeProfiles.departmentId, updated.id),
        ),
      )

    await writeAuditLog(
      {
        organizationId,
        category: 'organization',
        action: 'department.updated',
        actorUserId: input.actorUserId,
        entityType: 'department',
        entityId: updated.id,
        summary: `Updated department ${updated.name}`,
        metadata: {
          name: updated.name,
          code: updated.code,
          leadUserId: updated.leadUserId,
        },
        createdAt: now,
      },
      tx,
    )

    return {
      id: updated.id,
      organizationId: updated.organizationId,
      name: updated.name,
      code: updated.code,
      leadUserId: updated.leadUserId,
      memberCount: members.length,
      createdAt: updated.createdAt.getTime(),
    }
  })
}

export async function deleteTenantDepartment(
  departmentId: string,
  actorUserId: string,
): Promise<boolean> {
  const organizationId = getTenantId()
  const now = new Date()

  return withTenantTransaction(async (tx) => {
    const [deleted] = await tx
      .delete(schema.departments)
      .where(
        and(
          eq(schema.departments.id, departmentId),
          eq(schema.departments.organizationId, organizationId),
        ),
      )
      .returning({ id: schema.departments.id, name: schema.departments.name })

    if (!deleted) return false

    await writeAuditLog(
      {
        organizationId,
        category: 'organization',
        action: 'department.deleted',
        actorUserId,
        entityType: 'department',
        entityId: deleted.id,
        summary: `Deleted department ${deleted.name}`,
        createdAt: now,
      },
      tx,
    )
    return true
  })
}

export async function listTenantDirectory(): Promise<EmployeeDirectoryItem[]> {
  const organizationId = getTenantId()
  const db = getDb()

  const [userRows, profileRows, deptRows] = await Promise.all([
    db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        role: schema.organizationMemberships.role,
        isRootAdmin: schema.users.isRootAdmin,
      })
      .from(schema.organizationMemberships)
      .innerJoin(schema.users, eq(schema.users.id, schema.organizationMemberships.userId))
      .where(
        and(
          eq(schema.organizationMemberships.organizationId, organizationId),
          eq(schema.organizationMemberships.status, 'active'),
        ),
      )
      .orderBy(asc(schema.users.name)),
    db
      .select()
      .from(schema.employeeProfiles)
      .where(eq(schema.employeeProfiles.organizationId, organizationId)),
    db
      .select({ id: schema.departments.id, name: schema.departments.name })
      .from(schema.departments)
      .where(eq(schema.departments.organizationId, organizationId)),
  ])

  const userNameMap = new Map(userRows.map((row) => [row.id, row.name]))
  const deptNameMap = new Map(deptRows.map((row) => [row.id, row.name]))
  const profileMap = new Map(profileRows.map((row) => [row.userId, row]))

  return userRows.map((user) => {
    const profile = profileMap.get(user.id)
    const departmentId = profile?.departmentId ?? null
    const managerUserId = profile?.managerUserId ?? null

    return {
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isRootAdmin: user.isRootAdmin,
      employeeCode: profile?.employeeCode ?? '',
      jobTitle: profile?.jobTitle ?? '',
      departmentId,
      departmentName: departmentId ? (deptNameMap.get(departmentId) ?? null) : null,
      managerUserId,
      managerName: managerUserId ? (userNameMap.get(managerUserId) ?? null) : null,
      employmentType: (profile?.employmentType ?? 'full_time') as EmploymentType,
      employmentStatus: (profile?.employmentStatus ?? 'active') as EmploymentStatus,
      joinDate: profile?.joinDate ?? null,
      birthDate: profile?.birthDate ?? null,
      phone: profile?.phone ?? '',
      location: profile?.location ?? '',
    }
  })
}

export async function upsertEmployeeProfile(input: {
  userId: string
  actorUserId: string
  employeeCode?: string
  jobTitle?: string
  departmentId?: string | null
  managerUserId?: string | null
  employmentType?: EmploymentType
  employmentStatus?: EmploymentStatus
  joinDate?: string | null
  birthDate?: string | null
  phone?: string
  location?: string
}): Promise<boolean> {
  const organizationId = getTenantId()
  const now = new Date()

  return withTenantTransaction(async (tx) => {
    const [targetUser] = await tx
      .select({ id: schema.users.id, name: schema.users.name })
      .from(schema.organizationMemberships)
      .innerJoin(schema.users, eq(schema.users.id, schema.organizationMemberships.userId))
      .where(
        and(
          eq(schema.organizationMemberships.organizationId, organizationId),
          eq(schema.organizationMemberships.userId, input.userId),
          eq(schema.organizationMemberships.status, 'active'),
        ),
      )
      .limit(1)

    if (!targetUser) return false

    const [existing] = await tx
      .select()
      .from(schema.employeeProfiles)
      .where(eq(schema.employeeProfiles.userId, input.userId))
      .limit(1)

    const merged = {
      userId: input.userId,
      organizationId,
      employeeCode: input.employeeCode ?? existing?.employeeCode ?? '',
      jobTitle: input.jobTitle ?? existing?.jobTitle ?? '',
      departmentId:
        input.departmentId !== undefined
          ? input.departmentId
          : (existing?.departmentId ?? null),
      managerUserId:
        input.managerUserId !== undefined
          ? input.managerUserId
          : (existing?.managerUserId ?? null),
      employmentType: input.employmentType ?? existing?.employmentType ?? 'full_time',
      employmentStatus: input.employmentStatus ?? existing?.employmentStatus ?? 'active',
      joinDate:
        input.joinDate !== undefined ? input.joinDate : (existing?.joinDate ?? null),
      birthDate:
        input.birthDate !== undefined ? input.birthDate : (existing?.birthDate ?? null),
      phone: input.phone ?? existing?.phone ?? '',
      location: input.location ?? existing?.location ?? '',
      updatedAt: now,
    }

    if (existing) {
      await tx
        .update(schema.employeeProfiles)
        .set(merged)
        .where(eq(schema.employeeProfiles.userId, input.userId))
    } else {
      await tx.insert(schema.employeeProfiles).values({ ...merged, createdAt: now })
    }

    await writeAuditLog(
      {
        organizationId,
        category: 'user',
        action: 'employee_profile.updated',
        actorUserId: input.actorUserId,
        targetUserId: input.userId,
        entityType: 'employee_profile',
        entityId: input.userId,
        summary: `Updated employee profile for ${targetUser.name}`,
        createdAt: now,
      },
      tx,
    )
    return true
  })
}

export async function softDeleteEmployee(input: {
  userId: string
  actorUserId: string
}): Promise<{ ok: true } | { ok: false; status: 403 | 404; error: string }> {
  const organizationId = getTenantId()
  const now = new Date()

  return withTenantTransaction(async (tx) => {
    const [target] = await tx
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        isRootAdmin: schema.users.isRootAdmin,
      })
      .from(schema.organizationMemberships)
      .innerJoin(schema.users, eq(schema.users.id, schema.organizationMemberships.userId))
      .where(
        and(
          eq(schema.organizationMemberships.organizationId, organizationId),
          eq(schema.organizationMemberships.userId, input.userId),
          eq(schema.organizationMemberships.status, 'active'),
        ),
      )
      .limit(1)

    if (!target) {
      return { ok: false as const, status: 404 as const, error: 'Employee not found in organization.' }
    }
    if (target.id === input.actorUserId) {
      return { ok: false as const, status: 403 as const, error: 'You cannot deactivate your own account.' }
    }
    if (target.isRootAdmin) {
      return { ok: false as const, status: 403 as const, error: 'Cannot remove the root admin.' }
    }

    await tx
      .update(schema.organizationMemberships)
      .set({ status: 'suspended', updatedAt: now })
      .where(
        and(
          eq(schema.organizationMemberships.organizationId, organizationId),
          eq(schema.organizationMemberships.userId, input.userId),
        ),
      )

    await tx
      .update(schema.employeeProfiles)
      .set({ employmentStatus: 'exited', updatedAt: now })
      .where(
        and(
          eq(schema.employeeProfiles.organizationId, organizationId),
          eq(schema.employeeProfiles.userId, input.userId),
        ),
      )

    await writeAuditLog(
      {
        organizationId,
        category: 'user',
        action: 'employee.soft_deleted',
        actorUserId: input.actorUserId,
        targetUserId: target.id,
        entityType: 'user',
        entityId: target.id,
        summary: `Deactivated employee ${target.name} (${target.email})`,
        createdAt: now,
      },
      tx,
    )

    return { ok: true as const }
  })
}

export async function listTenantAnnouncements(): Promise<AnnouncementItem[]> {
  const organizationId = getTenantId()
  const rows = await getDb()
    .select({
      id: schema.announcements.id,
      title: schema.announcements.title,
      body: schema.announcements.body,
      category: schema.announcements.category,
      pinned: schema.announcements.pinned,
      authorName: schema.users.name,
      createdAt: schema.announcements.createdAt,
    })
    .from(schema.announcements)
    .leftJoin(schema.users, eq(schema.users.id, schema.announcements.authorUserId))
    .where(eq(schema.announcements.organizationId, organizationId))
    .orderBy(desc(schema.announcements.pinned), desc(schema.announcements.createdAt))
    .limit(50)

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    category: row.category as AnnouncementCategory,
    pinned: row.pinned,
    authorName: row.authorName,
    createdAt: row.createdAt.getTime(),
  }))
}

export async function createTenantAnnouncement(input: {
  title: string
  body: string
  category: AnnouncementCategory
  pinned: boolean
  authorUserId: string
}): Promise<AnnouncementItem> {
  const organizationId = getTenantId()
  const id = randomUUID()
  const now = new Date()

  await withTenantTransaction(async (tx) => {
    await tx.insert(schema.announcements).values({
      id,
      organizationId,
      title: input.title,
      body: input.body,
      category: input.category,
      pinned: input.pinned,
      authorUserId: input.authorUserId,
      createdAt: now,
      updatedAt: now,
    })
    await writeAuditLog(
      {
        organizationId,
        category: 'organization',
        action: 'announcement.created',
        actorUserId: input.authorUserId,
        entityType: 'announcement',
        entityId: id,
        summary: `Posted announcement: ${input.title}`,
        createdAt: now,
      },
      tx,
    )
  })

  return {
    id,
    title: input.title,
    body: input.body,
    category: input.category,
    pinned: input.pinned,
    authorName: null,
    createdAt: now.getTime(),
  }
}

export async function deleteTenantAnnouncement(
  announcementId: string,
  actorUserId: string,
): Promise<boolean> {
  const organizationId = getTenantId()
  const now = new Date()

  return withTenantTransaction(async (tx) => {
    const [deleted] = await tx
      .delete(schema.announcements)
      .where(
        and(
          eq(schema.announcements.id, announcementId),
          eq(schema.announcements.organizationId, organizationId),
        ),
      )
      .returning({ id: schema.announcements.id, title: schema.announcements.title })

    if (!deleted) return false

    await writeAuditLog(
      {
        organizationId,
        category: 'organization',
        action: 'announcement.deleted',
        actorUserId,
        entityType: 'announcement',
        entityId: deleted.id,
        summary: `Deleted announcement: ${deleted.title}`,
        createdAt: now,
      },
      tx,
    )
    return true
  })
}
