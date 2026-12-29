import { randomUUID } from 'node:crypto'
import { getDb, schema, type AppDatabase } from '@/db'

export type AuditCategory =
  | 'leave'
  | 'user'
  | 'timesheet'
  | 'policy'
  | 'holiday'
  | 'organization'
  | 'email'
  | 'auth'

export const AUDIT_CATEGORIES: readonly AuditCategory[] = [
  'leave',
  'user',
  'timesheet',
  'policy',
  'holiday',
  'organization',
  'email',
  'auth',
]

type DbOrTx = AppDatabase | Parameters<Parameters<AppDatabase['transaction']>[0]>[0]

export interface WriteAuditLogInput {
  organizationId: string
  category: AuditCategory
  action: string
  actorUserId?: string | null
  targetUserId?: string | null
  entityType?: string | null
  entityId?: string | null
  summary: string
  metadata?: Record<string, unknown>
  createdAt?: Date
}

export async function writeAuditLog(
  input: WriteAuditLogInput,
  executor: DbOrTx = getDb(),
): Promise<void> {
  await executor.insert(schema.auditLogs).values({
    id: randomUUID(),
    organizationId: input.organizationId,
    category: input.category,
    action: input.action,
    actorUserId: input.actorUserId ?? null,
    targetUserId: input.targetUserId ?? null,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
    summary: input.summary,
    metadata: input.metadata ?? {},
    createdAt: input.createdAt ?? new Date(),
  })
}
