import { randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { writeAuditLog } from '@/adapters/audit/logger'
import { getDb, schema } from '@/db'
import { getTenantId, withTenantTransaction } from '@/lib/tenantContext'
import {
  DEFAULT_TEMPLATES_BY_KEY,
  EMAIL_TEMPLATE_KEYS,
  type EmailTemplateKey,
  type EmailTemplateRecord,
  type ShortTimeAlertConfig,
} from '../domain'

function mapTemplateRow(row: typeof schema.emailTemplates.$inferSelect): EmailTemplateRecord {
  return {
    id: row.id,
    templateKey: row.templateKey as EmailTemplateKey,
    name: row.name,
    subject: row.subject,
    heading: row.heading,
    bodyText: row.bodyText,
    ctaLabel: row.ctaLabel,
    ctaUrl: row.ctaUrl,
    accentColor: row.accentColor,
    footerText: row.footerText,
    enabled: row.enabled,
    updatedAt: row.updatedAt.getTime(),
  }
}

export async function getOrgEmailTemplate(
  organizationId: string,
  templateKey: EmailTemplateKey,
): Promise<EmailTemplateRecord> {
  const db = getDb()
  const [existing] = await db
    .select()
    .from(schema.emailTemplates)
    .where(
      and(
        eq(schema.emailTemplates.organizationId, organizationId),
        eq(schema.emailTemplates.templateKey, templateKey),
      ),
    )
    .limit(1)

  if (existing) return mapTemplateRow(existing)

  return {
    id: `default_${templateKey}`,
    ...DEFAULT_TEMPLATES_BY_KEY[templateKey],
    updatedAt: Date.now(),
  }
}

export async function getOrgShortTimeTemplate(
  organizationId: string,
): Promise<EmailTemplateRecord> {
  return getOrgEmailTemplate(organizationId, 'short_time_alert')
}

export async function listOrgEmailTemplates(
  organizationId: string,
): Promise<EmailTemplateRecord[]> {
  const rows = await getDb()
    .select()
    .from(schema.emailTemplates)
    .where(eq(schema.emailTemplates.organizationId, organizationId))
  const rowMap = new Map(rows.map((row) => [row.templateKey as EmailTemplateKey, mapTemplateRow(row)]))

  return EMAIL_TEMPLATE_KEYS.map(
    (key) =>
      rowMap.get(key) ?? {
        id: `default_${key}`,
        ...DEFAULT_TEMPLATES_BY_KEY[key],
        updatedAt: Date.now(),
      },
  )
}

export async function getTenantShortTimeAlertConfig(): Promise<ShortTimeAlertConfig> {
  const organizationId = getTenantId()
  const [existing] = await getDb()
    .select()
    .from(schema.shortTimeAlertConfigs)
    .where(eq(schema.shortTimeAlertConfigs.organizationId, organizationId))
    .limit(1)

  if (!existing) {
    return {
      organizationId,
      enabled: false,
      minShortfallMinutes: 60,
      scheduleDays: [5],
      notifyEmployee: true,
      notifyAdmin: false,
      lastRunAt: null,
    }
  }

  return {
    organizationId: existing.organizationId,
    enabled: existing.enabled,
    minShortfallMinutes: existing.minShortfallMinutes,
    scheduleDays: existing.scheduleDays,
    notifyEmployee: existing.notifyEmployee,
    notifyAdmin: existing.notifyAdmin,
    lastRunAt: existing.lastRunAt ? existing.lastRunAt.getTime() : null,
  }
}

export async function upsertTenantEmailTemplate(input: {
  templateKey: EmailTemplateKey
  name: string
  subject: string
  heading: string
  bodyText: string
  ctaLabel: string
  ctaUrl: string
  accentColor: string
  footerText: string
  enabled: boolean
  actorUserId: string
}): Promise<EmailTemplateRecord> {
  const organizationId = getTenantId()
  const now = new Date()

  return withTenantTransaction(async (tx) => {
    const [existing] = await tx
      .select({ id: schema.emailTemplates.id })
      .from(schema.emailTemplates)
      .where(
        and(
          eq(schema.emailTemplates.organizationId, organizationId),
          eq(schema.emailTemplates.templateKey, input.templateKey),
        ),
      )
      .limit(1)

    const savedId = existing?.id ?? randomUUID()
    if (existing) {
      await tx
        .update(schema.emailTemplates)
        .set({
          name: input.name,
          subject: input.subject,
          heading: input.heading,
          bodyText: input.bodyText,
          ctaLabel: input.ctaLabel,
          ctaUrl: input.ctaUrl,
          accentColor: input.accentColor,
          footerText: input.footerText,
          enabled: input.enabled,
          updatedByUserId: input.actorUserId,
          updatedAt: now,
        })
        .where(eq(schema.emailTemplates.id, existing.id))
    } else {
      await tx.insert(schema.emailTemplates).values({
        id: savedId,
        organizationId,
        templateKey: input.templateKey,
        name: input.name,
        subject: input.subject,
        heading: input.heading,
        bodyText: input.bodyText,
        ctaLabel: input.ctaLabel,
        ctaUrl: input.ctaUrl,
        accentColor: input.accentColor,
        footerText: input.footerText,
        enabled: input.enabled,
        updatedByUserId: input.actorUserId,
        createdAt: now,
        updatedAt: now,
      })
    }

    await writeAuditLog(
      {
        organizationId,
        category: 'email',
        action: 'email_template.updated',
        actorUserId: input.actorUserId,
        entityType: 'email_template',
        entityId: savedId,
        summary: `Updated email template "${input.name}"`,
        metadata: { templateKey: input.templateKey, enabled: input.enabled },
        createdAt: now,
      },
      tx,
    )

    return {
      id: savedId,
      templateKey: input.templateKey,
      name: input.name,
      subject: input.subject,
      heading: input.heading,
      bodyText: input.bodyText,
      ctaLabel: input.ctaLabel,
      ctaUrl: input.ctaUrl,
      accentColor: input.accentColor,
      footerText: input.footerText,
      enabled: input.enabled,
      updatedAt: now.getTime(),
    }
  })
}

export async function upsertTenantShortTimeAlertConfig(input: {
  enabled: boolean
  minShortfallMinutes: number
  scheduleDays: number[]
  notifyEmployee: boolean
  notifyAdmin: boolean
  actorUserId: string
}): Promise<ShortTimeAlertConfig> {
  const organizationId = getTenantId()
  const now = new Date()

  return withTenantTransaction(async (tx) => {
    await tx
      .insert(schema.shortTimeAlertConfigs)
      .values({
        organizationId,
        enabled: input.enabled,
        minShortfallMinutes: input.minShortfallMinutes,
        scheduleDays: input.scheduleDays,
        notifyEmployee: input.notifyEmployee,
        notifyAdmin: input.notifyAdmin,
        updatedByUserId: input.actorUserId,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: schema.shortTimeAlertConfigs.organizationId,
        set: {
          enabled: input.enabled,
          minShortfallMinutes: input.minShortfallMinutes,
          scheduleDays: input.scheduleDays,
          notifyEmployee: input.notifyEmployee,
          notifyAdmin: input.notifyAdmin,
          updatedByUserId: input.actorUserId,
          updatedAt: now,
        },
      })

    await writeAuditLog(
      {
        organizationId,
        category: 'policy',
        action: 'short_time_alert.updated',
        actorUserId: input.actorUserId,
        entityType: 'short_time_alert_config',
        entityId: organizationId,
        summary: `Updated short-time alert rule (${input.enabled ? 'enabled' : 'disabled'}, threshold ${input.minShortfallMinutes}m)`,
        metadata: {
          enabled: input.enabled,
          minShortfallMinutes: input.minShortfallMinutes,
          scheduleDays: input.scheduleDays,
        },
        createdAt: now,
      },
      tx,
    )

    const [saved] = await tx
      .select()
      .from(schema.shortTimeAlertConfigs)
      .where(eq(schema.shortTimeAlertConfigs.organizationId, organizationId))
      .limit(1)

    return {
      organizationId,
      enabled: saved?.enabled ?? input.enabled,
      minShortfallMinutes: saved?.minShortfallMinutes ?? input.minShortfallMinutes,
      scheduleDays: saved?.scheduleDays ?? input.scheduleDays,
      notifyEmployee: saved?.notifyEmployee ?? input.notifyEmployee,
      notifyAdmin: saved?.notifyAdmin ?? input.notifyAdmin,
      lastRunAt: saved?.lastRunAt ? saved.lastRunAt.getTime() : null,
    }
  })
}
