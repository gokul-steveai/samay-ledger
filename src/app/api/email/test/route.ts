import { NextResponse } from 'next/server'
import { requirePermission } from '@/adapters/auth/guards'
import { getGmailConfig, GmailSmtpAdapter } from '@/adapters/email/gmail'
import { checkRateLimit, getClientKey } from '@/lib/rateLimit'

export async function POST(request: Request) {
  const rl = checkRateLimit(getClientKey(request, 'email-test'), 6, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, message: 'Too many verification attempts. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    )
  }

  const auth = await requirePermission('digests:send')
  if ('error' in auth) return auth.error

  const gmailCfg = getGmailConfig()
  if (!gmailCfg) {
    return NextResponse.json(
      {
        ok: false,
        message: 'GMAIL_USER and GMAIL_APP_PASSWORD are not configured in server env.',
      },
      { status: 400 },
    )
  }

  const adapter = new GmailSmtpAdapter(gmailCfg)
  const result = await adapter.verify()
  return NextResponse.json(result, { status: result.ok ? 200 : 502 })
}
