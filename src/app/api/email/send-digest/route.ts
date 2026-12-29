import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { renderDigestHtml } from '@/adapters/email/template'
import { resolveEmailAdapter } from '@/adapters/email/registry'
import { AUTH_COOKIE_NAME, verifySessionToken } from '@/adapters/auth/session'
import { hasPermission } from '@/core/config/rbac'
import { BRAND } from '@/core/config/brand'
import { checkRateLimit, getClientKey } from '@/lib/rateLimit'

const SafeCssColorSchema = z
  .string()
  .regex(
    /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\))$/,
    'Invalid CSS color value',
  )

const BodySchema = z.object({
  to: z.string().min(3).max(400),
  subject: z.string().min(2).max(200),
  periodLabel: z.string().min(1).max(100),
  totalLogged: z.string().min(1).max(40),
  totalTarget: z.string().min(1).max(40),
  deltaLabel: z.string().min(1).max(60),
  coveragePct: z.number().min(0).max(500).default(0),
  leaveLabel: z.string().max(200).default('No leave scheduled in this period'),
  summaryNote: z.string().max(1200).default(''),
  footerNote: z.string().max(200).optional(),
  previewOnly: z.boolean().default(false),
  sections: z
    .object({
      kpis: z.boolean().default(true),
      dailyBreakdown: z.boolean().default(true),
      categoryMix: z.boolean().default(true),
      leaveSummary: z.boolean().default(true),
      sessionLog: z.boolean().default(true),
      customNote: z.boolean().default(true),
    })
    .default({
      kpis: true,
      dailyBreakdown: true,
      categoryMix: true,
      leaveSummary: true,
      sessionLog: true,
      customNote: true,
    }),
  theme: z
    .object({
      mode: z.enum(['dark', 'light']),
      canvas: SafeCssColorSchema,
      surface: SafeCssColorSchema,
      elevated: SafeCssColorSchema,
      border: SafeCssColorSchema,
      ink: SafeCssColorSchema,
      inkMuted: SafeCssColorSchema,
      accent: SafeCssColorSchema,
      accentInk: SafeCssColorSchema,
      covered: SafeCssColorSchema,
      warning: SafeCssColorSchema,
    })
    .default({
      mode: 'dark',
      canvas: '#090C12',
      surface: '#111722',
      elevated: '#172030',
      border: 'rgba(255,255,255,0.08)',
      ink: '#F2F5F9',
      inkMuted: '#8B97AB',
      accent: '#5CE6A0',
      accentInk: '#06140E',
      covered: '#38BDF8',
      warning: '#F59E0B',
    }),
  days: z
    .array(
      z.object({
        label: z.string(),
        logged: z.string(),
        target: z.string(),
        pct: z.number().min(0).max(100),
      }),
    )
    .max(31),
  categories: z
    .array(
      z.object({
        category: z.string(),
        duration: z.string(),
        pct: z.number().min(0).max(100),
      }),
    )
    .max(20)
    .default([]),
  sessions: z
    .array(
      z.object({
        dateKey: z.string(),
        title: z.string(),
        category: z.string(),
        duration: z.string(),
        billable: z.boolean(),
      }),
    )
    .max(50)
    .default([]),
})

export async function POST(request: Request) {
  const rl = checkRateLimit(getClientKey(request, 'email-digest'), 12, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded for email reports.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    )
  }

  try {
    const json: unknown = await request.json()
    const parsed = BodySchema.safeParse(json)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid digest payload', issues: parsed.error.issues },
        { status: 400 },
      )
    }

    // Require authentication AND digests:send permission for live sending
    if (!parsed.data.previewOnly) {
      const store = await cookies()
      const user = verifySessionToken(store.get(AUTH_COOKIE_NAME)?.value)
      if (!user) {
        return NextResponse.json(
          { error: 'Sign in required to send email reports.' },
          { status: 401 },
        )
      }
      if (!hasPermission(user.role, 'digests:send')) {
        return NextResponse.json(
          { error: `Role "${user.role}" cannot send email digests.` },
          { status: 403 },
        )
      }
    }

    const html = renderDigestHtml({
      brandName: BRAND.name,
      periodLabel: parsed.data.periodLabel,
      totalLogged: parsed.data.totalLogged,
      totalTarget: parsed.data.totalTarget,
      deltaLabel: parsed.data.deltaLabel,
      coveragePct: parsed.data.coveragePct,
      leaveLabel: parsed.data.leaveLabel,
      summaryNote: parsed.data.summaryNote,
      footerNote: parsed.data.footerNote,
      sections: parsed.data.sections,
      theme: parsed.data.theme,
      days: parsed.data.days,
      categories: parsed.data.categories,
      sessions: parsed.data.sessions,
    })

    if (parsed.data.previewOnly) {
      return NextResponse.json({
        id: `preview_${Date.now()}`,
        status: 'preview',
        provider: 'live-preview',
        html,
      })
    }

    const recipients = parsed.data.to
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const emailValidator = z.email()
    if (
      recipients.length === 0 ||
      recipients.some((addr) => !emailValidator.safeParse(addr).success)
    ) {
      return NextResponse.json(
        { error: 'Enter one or more valid email addresses separated by commas.' },
        { status: 400 },
      )
    }

    const adapter = resolveEmailAdapter()
    const result = await adapter.send({
      to: recipients.join(', '),
      subject: parsed.data.subject,
      html,
    })

    return NextResponse.json(result, {
      status: result.status === 'failed' ? 502 : 200,
    })
  } catch (err) {
    console.error('[email/send-digest] failed:', err)
    return NextResponse.json({ error: 'Unable to send digest' }, { status: 500 })
  }
}
