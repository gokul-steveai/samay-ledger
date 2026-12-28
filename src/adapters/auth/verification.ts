import { createHash, randomBytes } from 'node:crypto'
import { resolveEmailAdapter } from '@/adapters/email/registry'
import { BRAND } from '@/core/config/brand'

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function hashVerificationToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex')
}

export function createVerificationToken(): {
  rawToken: string
  tokenHash: string
  expiresAt: Date
} {
  const rawToken = randomBytes(32).toString('base64url')
  return {
    rawToken,
    tokenHash: hashVerificationToken(rawToken),
    expiresAt: new Date(Date.now() + VERIFICATION_TTL_MS),
  }
}

export function getRequestOrigin(request: Request): string {
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
  const host =
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ??
    request.headers.get('host')?.trim()
  if (proto && host) return `${proto}://${host}`
  if (host) {
    const scheme = request.url.startsWith('https://') ? 'https' : 'http'
    return `${scheme}://${host}`
  }
  return new URL(request.url).origin
}

export function buildVerificationEmailHtml(input: {
  name: string
  verifyUrl: string
}): string {
  const safeName = escapeHtml(input.name)
  const safeUrl = escapeHtml(input.verifyUrl)
  const safeBrand = escapeHtml(BRAND.name)

  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="padding:28px 28px 16px;">
          <div style="font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#059669;margin-bottom:8px;">${safeBrand}</div>
          <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#18181b;">Verify your email address</h1>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#52525b;">
            Hi ${safeName}, confirm your email address to activate your ${safeBrand} account. This link expires in 24 hours.
          </p>
          <a href="${safeUrl}" style="display:inline-block;padding:11px 20px;background:#059669;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;border-radius:8px;">
            Verify email address
          </a>
        </td>
      </tr>
      <tr>
        <td style="padding:16px 28px 24px;border-top:1px solid #f4f4f5;font-size:12px;line-height:1.5;color:#71717a;">
          If the button does not work, copy and paste this URL into your browser:<br />
          <span style="word-break:break-all;color:#3f3f46;">${safeUrl}</span>
        </td>
      </tr>
    </table>
  </body>
</html>`
}

export async function sendVerificationEmail(input: {
  request: Request
  name: string
  email: string
  rawToken: string
}): Promise<{ status: 'sent' | 'preview' | 'failed'; previewUrl?: string; error?: string }> {
  const origin = getRequestOrigin(input.request)
  const verifyUrl = `${origin}/verify-email?token=${encodeURIComponent(input.rawToken)}`
  const adapter = resolveEmailAdapter()
  const result = await adapter.send({
    to: input.email,
    subject: `Verify your ${BRAND.name} email address`,
    html: buildVerificationEmailHtml({ name: input.name, verifyUrl }),
  })

  if (result.status === 'preview') {
    return {
      status: 'preview',
      previewUrl: process.env.NODE_ENV === 'production' ? undefined : verifyUrl,
    }
  }
  if (result.status === 'sent') {
    return { status: 'sent' }
  }
  return { status: 'failed', error: result.message }
}
