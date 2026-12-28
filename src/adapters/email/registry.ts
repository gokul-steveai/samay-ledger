import type {
  EmailProviderAdapter,
  EmailSendResult,
} from '@/core/contracts/adapters'
import { getGmailConfig, GmailSmtpAdapter } from './gmail'

export class ConsolePreviewEmailAdapter implements EmailProviderAdapter {
  readonly id = 'preview'

  async send(input: {
    to: string
    subject: string
    html: string
  }): Promise<EmailSendResult> {
    return {
      id: `preview_${Date.now()}`,
      status: 'preview',
      provider: this.id,
      html: input.html,
      message:
        'Preview mode active. Set GMAIL_USER and GMAIL_APP_PASSWORD (with EMAIL_PROVIDER=gmail) to send via Gmail.',
    }
  }
}

export function resolveEmailAdapter(): EmailProviderAdapter {
  const provider = (process.env.EMAIL_PROVIDER || 'preview').toLowerCase()
  if (provider === 'gmail') {
    const gmailCfg = getGmailConfig()
    if (gmailCfg) {
      return new GmailSmtpAdapter(gmailCfg)
    }
  }
  return new ConsolePreviewEmailAdapter()
}
