import { randomBytes } from 'node:crypto'
import { resolveEmailAdapter } from '@/adapters/email/registry'
import { BRAND } from '@/core/config/brand'
import { getRequestOrigin, hashVerificationToken } from './verification'

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function createInvitationToken(): {
  rawToken: string
  tokenHash: string
  expiresAt: Date
} {
  const rawToken = randomBytes(32).toString('base64url')
  return {
    rawToken,
    tokenHash: hashVerificationToken(rawToken),
    expiresAt: new Date(Date.now() + INVITE_TTL_MS),
  }
}

export async function sendInvitationEmail(input: {
  request: Request
  to: string
  organizationName: string
  inviterName: string
  role: string
  rawToken: string
}): Promise<{ status: 'sent' | 'preview' | 'failed'; previewUrl?: string; error?: string }> {
  const origin = getRequestOrigin(input.request)
  const inviteUrl = `${origin}/invite?token=${encodeURIComponent(input.rawToken)}`
  const safeOrg = escapeHtml(input.organizationName)
  const safeInviter = escapeHtml(input.inviterName)
  const safeRole = escapeHtml(input.role)
  const safeUrl = escapeHtml(inviteUrl)
  const safeBrand = escapeHtml(BRAND.name)

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="padding:28px 28px 16px;">
          <div style="font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#059669;margin-bottom:8px;">${safeBrand}</div>
          <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#18181b;">Join ${safeOrg}</h1>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#52525b;">
            ${safeInviter} invited you to join <strong>${safeOrg}</strong> as <strong>${safeRole}</strong>. This invitation expires in 7 days.
          </p>
          <a href="${safeUrl}" style="display:inline-block;padding:11px 20px;background:#059669;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;border-radius:8px;">
            Accept invitation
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

  const adapter = resolveEmailAdapter()
  const result = await adapter.send({
    to: input.to,
    subject: `Invitation to join ${input.organizationName} on ${BRAND.name}`,
    html,
  })

  if (result.status === 'preview') {
    return {
      status: 'preview',
      previewUrl: process.env.NODE_ENV === 'production' ? undefined : inviteUrl,
    }
  }
  if (result.status === 'sent') return { status: 'sent' }
  return { status: 'failed', error: result.message }
}
