export type EmailTemplateKey =
  | 'short_time_alert'
  | 'weekly_report'
  | 'monthly_report'
  | 'birthday_wish'

export const EMAIL_TEMPLATE_KEYS: readonly EmailTemplateKey[] = [
  'short_time_alert',
  'weekly_report',
  'monthly_report',
  'birthday_wish',
] as const

export interface EmailTemplateRecord {
  id: string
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
  updatedAt: number
}

export interface ShortTimeAlertConfig {
  organizationId: string
  enabled: boolean
  minShortfallMinutes: number
  scheduleDays: number[]
  notifyEmployee: boolean
  notifyAdmin: boolean
  lastRunAt: number | null
}

export interface TemplateVariableSpec {
  token: string
  label: string
  sample: string
}

export const SHORT_TIME_TEMPLATE_VARIABLES: readonly TemplateVariableSpec[] = [
  { token: '{{employeeName}}', label: 'Employee Name', sample: 'Aarav Sharma' },
  { token: '{{organizationName}}', label: 'Organization', sample: 'StevesAI Labs' },
  { token: '{{weekRange}}', label: 'Week Range', sample: '2026-12-28 to 2027-01-03' },
  { token: '{{loggedHours}}', label: 'Logged Hours', sample: '34h 00m' },
  { token: '{{targetHours}}', label: 'Target Hours', sample: '42h 30m' },
  { token: '{{shortfallHours}}', label: 'Shortfall', sample: '8h 30m' },
  { token: '{{holidayCount}}', label: 'Org Holidays', sample: '1' },
]

export const REPORT_TEMPLATE_VARIABLES: readonly TemplateVariableSpec[] = [
  { token: '{{employeeName}}', label: 'Employee Name', sample: 'Aarav Sharma' },
  { token: '{{organizationName}}', label: 'Organization', sample: 'StevesAI Labs' },
  { token: '{{periodLabel}}', label: 'Period', sample: 'Dec 2026' },
  { token: '{{loggedHours}}', label: 'Logged Hours', sample: '162h 30m' },
  { token: '{{targetHours}}', label: 'Target Hours', sample: '170h 00m' },
  { token: '{{coveragePct}}', label: 'Coverage %', sample: '96%' },
  { token: '{{leaveHours}}', label: 'Leave Hours', sample: '8h 30m' },
]

export const BIRTHDAY_TEMPLATE_VARIABLES: readonly TemplateVariableSpec[] = [
  { token: '{{employeeName}}', label: 'Employee Name', sample: 'Aarav Sharma' },
  { token: '{{organizationName}}', label: 'Organization', sample: 'StevesAI Labs' },
  { token: '{{departmentName}}', label: 'Department', sample: 'Engineering' },
  { token: '{{birthdayDate}}', label: 'Date', sample: 'December 30' },
]

export const TEMPLATE_VARIABLES_BY_KEY: Record<EmailTemplateKey, readonly TemplateVariableSpec[]> = {
  short_time_alert: SHORT_TIME_TEMPLATE_VARIABLES,
  weekly_report: REPORT_TEMPLATE_VARIABLES,
  monthly_report: REPORT_TEMPLATE_VARIABLES,
  birthday_wish: BIRTHDAY_TEMPLATE_VARIABLES,
}

export const DEFAULT_TEMPLATES_BY_KEY: Record<
  EmailTemplateKey,
  Omit<EmailTemplateRecord, 'id' | 'updatedAt'>
> = {
  short_time_alert: {
    templateKey: 'short_time_alert',
    name: 'Short Time Alert',
    subject: 'Weekly timesheet shortfall reminder ({{shortfallHours}} remaining)',
    heading: 'Friendly reminder to complete your weekly hours',
    bodyText:
      'Hi {{employeeName}},\n\nFor the week of {{weekRange}}, you have logged {{loggedHours}} against an adjusted target of {{targetHours}} (after {{holidayCount}} organization holiday).\n\nYou are currently short by {{shortfallHours}}. Please update your timesheet or submit an attendance regularization request if needed.',
    ctaLabel: 'Open My Timesheet',
    ctaUrl: '',
    accentColor: '#0f766e',
    footerText: 'Automated notification from {{organizationName}} HRMS',
    enabled: true,
  },
  weekly_report: {
    templateKey: 'weekly_report',
    name: 'Weekly Report',
    subject: 'Weekly timesheet summary: {{periodLabel}} ({{coveragePct}})',
    heading: 'Your weekly timesheet summary',
    bodyText:
      'Hi {{employeeName}},\n\nHere is your summary for {{periodLabel}}:\nLogged: {{loggedHours}} / Target: {{targetHours}} ({{coveragePct}} coverage).\nLeave credited: {{leaveHours}}.\n\nThank you for keeping your timesheet up to date.',
    ctaLabel: 'View Reports',
    ctaUrl: '',
    accentColor: '#2563eb',
    footerText: 'Automated weekly report from {{organizationName}} HRMS',
    enabled: true,
  },
  monthly_report: {
    templateKey: 'monthly_report',
    name: 'Monthly Report',
    subject: 'Monthly attendance & hours report: {{periodLabel}}',
    heading: 'Monthly attendance summary',
    bodyText:
      'Hi {{employeeName}},\n\nHere is your attendance summary for {{periodLabel}}:\nTotal logged: {{loggedHours}} against a target of {{targetHours}} ({{coveragePct}} coverage).\nLeave credited: {{leaveHours}}.\n\nReach out to HR if any entry needs correction.',
    ctaLabel: 'Review Attendance',
    ctaUrl: '',
    accentColor: '#4f46e5',
    footerText: 'Automated monthly report from {{organizationName}} HRMS',
    enabled: true,
  },
  birthday_wish: {
    templateKey: 'birthday_wish',
    name: 'Birthday Wish',
    subject: 'Happy Birthday, {{employeeName}}!',
    heading: 'Wishing you a wonderful birthday, {{employeeName}}',
    bodyText:
      'Hi {{employeeName}},\n\nEveryone at {{organizationName}} (especially the {{departmentName}} team) wishes you a very happy birthday on {{birthdayDate}}!\n\nThank you for everything you bring to the team. Enjoy your special day.',
    ctaLabel: '',
    ctaUrl: '',
    accentColor: '#db2777',
    footerText: 'Warm wishes from {{organizationName}} HR Team',
    enabled: true,
  },
}

export const DEFAULT_SHORT_TIME_TEMPLATE = DEFAULT_TEMPLATES_BY_KEY.short_time_alert

export function getSampleTemplateVariables(
  templateKey: EmailTemplateKey = 'short_time_alert',
): Record<string, string> {
  const result: Record<string, string> = {}
  for (const spec of TEMPLATE_VARIABLES_BY_KEY[templateKey]) {
    const key = spec.token.replace(/^\{\{|\}\}$/g, '')
    result[key] = spec.sample
  }
  return result
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function sanitizeHexColor(value: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim()) ? value.trim() : '#0f766e'
}

function sanitizeUrl(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed
  }
  return ''
}

export function interpolateText(
  template: string,
  variables: Record<string, string>,
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    return Object.prototype.hasOwnProperty.call(variables, key)
      ? (variables[key] ?? '')
      : match
  })
}

export function renderEmailTemplate(
  template: Pick<
    EmailTemplateRecord,
    'subject' | 'heading' | 'bodyText' | 'ctaLabel' | 'ctaUrl' | 'accentColor' | 'footerText'
  >,
  variables: Record<string, string>,
): { subject: string; html: string } {
  const subject = interpolateText(template.subject, variables)
  const heading = escapeHtml(interpolateText(template.heading, variables))
  const bodyParagraphs = interpolateText(template.bodyText, variables)
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map(
      (paragraph) =>
        `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(paragraph).replaceAll('\n', '<br />')}</p>`,
    )
    .join('')

  const accent = sanitizeHexColor(template.accentColor)
  const ctaUrl = sanitizeUrl(interpolateText(template.ctaUrl, variables))
  const ctaLabel = escapeHtml(interpolateText(template.ctaLabel, variables))
  const footer = escapeHtml(interpolateText(template.footerText, variables))

  const ctaBlock =
    ctaLabel && ctaUrl
      ? `<div style="margin:24px 0 8px;"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:${accent};color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;">${ctaLabel}</a></div>`
      : ''

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
      <tr>
        <td style="height:4px;background:${accent};"></td>
      </tr>
      <tr>
        <td style="padding:28px 28px 22px;">
          <h1 style="margin:0 0 16px;font-size:18px;line-height:1.35;color:#0f172a;">${heading}</h1>
          ${bodyParagraphs}
          ${ctaBlock}
        </td>
      </tr>
      <tr>
        <td style="padding:14px 28px;border-top:1px solid #e2e8f0;background:#f8fafc;font-size:11px;color:#64748b;">
          ${footer || 'Automated HRMS notification'}
        </td>
      </tr>
    </table>
  </body>
</html>`

  return { subject, html }
}
