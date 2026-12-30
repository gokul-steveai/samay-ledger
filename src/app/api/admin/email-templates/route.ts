import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withTenantRoute } from '@/lib/tenantContext'
import {
  getTenantShortTimeAlertConfig,
  listOrgEmailTemplates,
  upsertTenantEmailTemplate,
  upsertTenantShortTimeAlertConfig,
} from '@/modules/notifications/application'

const UpdateTemplateSchema = z.object({
  kind: z.literal('template'),
  templateKey: z
    .enum(['short_time_alert', 'weekly_report', 'monthly_report', 'birthday_wish'])
    .default('short_time_alert'),
  name: z.string().trim().min(1).max(80).default('Short Time Alert'),
  subject: z.string().trim().min(1).max(200),
  heading: z.string().trim().min(1).max(200),
  bodyText: z.string().trim().min(1).max(4000),
  ctaLabel: z.string().trim().max(60).default(''),
  ctaUrl: z.string().trim().max(500).default(''),
  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Use a 6-digit hex color like #0f766e.'),
  footerText: z.string().trim().max(240).default(''),
  enabled: z.boolean().default(true),
})

const UpdateConfigSchema = z.object({
  kind: z.literal('config'),
  enabled: z.boolean(),
  minShortfallMinutes: z.number().int().min(15).max(2400),
  scheduleDays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  notifyEmployee: z.boolean(),
  notifyAdmin: z.boolean(),
})

const PutSchema = z.discriminatedUnion('kind', [UpdateTemplateSchema, UpdateConfigSchema])

export async function GET() {
  return withTenantRoute('members:manage', async (context) => {
    try {
      const [templates, config] = await Promise.all([
        listOrgEmailTemplates(context.organizationId),
        getTenantShortTimeAlertConfig(),
      ])
      return NextResponse.json({
        templates,
        template: templates[0] ?? null,
        config,
      })
    } catch (error) {
      console.error('[admin/email-templates] load failed:', error)
      return NextResponse.json(
        { error: 'Unable to load email template settings.' },
        { status: 500 },
      )
    }
  })
}

export async function PUT(request: Request) {
  return withTenantRoute('members:manage', async (context) => {
    try {
      const raw: unknown = await request.json()
      const parsed = PutSchema.safeParse(raw)
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? 'Invalid email settings payload.' },
          { status: 400 },
        )
      }

      if (parsed.data.kind === 'template') {
        const template = await upsertTenantEmailTemplate({
          templateKey: parsed.data.templateKey,
          name: parsed.data.name,
          subject: parsed.data.subject,
          heading: parsed.data.heading,
          bodyText: parsed.data.bodyText,
          ctaLabel: parsed.data.ctaLabel,
          ctaUrl: parsed.data.ctaUrl,
          accentColor: parsed.data.accentColor,
          footerText: parsed.data.footerText,
          enabled: parsed.data.enabled,
          actorUserId: context.userId,
        })
        return NextResponse.json({ ok: true, template })
      }

      const uniqueDays = [...new Set(parsed.data.scheduleDays)].sort((first, second) => first - second)
      const config = await upsertTenantShortTimeAlertConfig({
        enabled: parsed.data.enabled,
        minShortfallMinutes: parsed.data.minShortfallMinutes,
        scheduleDays: uniqueDays,
        notifyEmployee: parsed.data.notifyEmployee,
        notifyAdmin: parsed.data.notifyAdmin,
        actorUserId: context.userId,
      })
      return NextResponse.json({ ok: true, config })
    } catch (error) {
      console.error('[admin/email-templates] update failed:', error)
      return NextResponse.json(
        { error: 'Unable to save email template settings.' },
        { status: 500 },
      )
    }
  })
}
