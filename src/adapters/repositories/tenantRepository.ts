import { randomUUID } from 'node:crypto'
import { and, asc, eq } from 'drizzle-orm'
import { getDb, schema } from '@/db'
import { getTenantId, requireTenantContext } from '@/lib/tenantContext'

export async function listTenantHolidays() {
  const organizationId = getTenantId()
  const rows = await getDb()
    .select({
      id: schema.organizationHolidays.id,
      holidayDate: schema.organizationHolidays.holidayDate,
      name: schema.organizationHolidays.name,
      createdAt: schema.organizationHolidays.createdAt,
    })
    .from(schema.organizationHolidays)
    .where(eq(schema.organizationHolidays.organizationId, organizationId))
    .orderBy(asc(schema.organizationHolidays.holidayDate))

  return rows.map((row) => ({
    id: row.id,
    holidayDate: row.holidayDate,
    name: row.name,
    createdAt: row.createdAt.getTime(),
  }))
}

export async function createTenantHoliday(input: {
  holidayDate: string
  name: string
}) {
  const context = requireTenantContext()
  const [created] = await getDb()
    .insert(schema.organizationHolidays)
    .values({
      id: randomUUID(),
      organizationId: context.organizationId,
      holidayDate: input.holidayDate,
      name: input.name.trim(),
      createdByUserId: context.userId,
    })
    .returning()

  return created
    ? {
      id: created.id,
      holidayDate: created.holidayDate,
      name: created.name,
      createdAt: created.createdAt.getTime(),
    }
    : null
}

export async function deleteTenantHoliday(id: string) {
  const organizationId = getTenantId()
  const [deleted] = await getDb()
    .delete(schema.organizationHolidays)
    .where(
      and(
        eq(schema.organizationHolidays.id, id),
        eq(schema.organizationHolidays.organizationId, organizationId),
      ),
    )
    .returning({ id: schema.organizationHolidays.id })

  return deleted ?? null
}

export async function findTenantUserById(userId: string) {
  const organizationId = getTenantId()
  const [target] = await getDb()
    .select({
      id: schema.users.id,
      email: schema.users.email,
      isRootAdmin: schema.users.isRootAdmin,
    })
    .from(schema.organizationMemberships)
    .innerJoin(schema.users, eq(schema.users.id, schema.organizationMemberships.userId))
    .where(
      and(
        eq(schema.organizationMemberships.organizationId, organizationId),
        eq(schema.organizationMemberships.userId, userId),
        eq(schema.organizationMemberships.status, 'active'),
      ),
    )
    .limit(1)

  return target ?? null
}

export async function deleteTenantUser(userId: string) {
  const organizationId = getTenantId()
  const [deleted] = await getDb()
    .delete(schema.users)
    .where(
      and(
        eq(schema.users.id, userId),
        eq(schema.users.organizationId, organizationId),
      ),
    )
    .returning({ id: schema.users.id })

  return deleted ?? null
}
