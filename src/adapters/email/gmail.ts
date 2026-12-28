import nodemailer from 'nodemailer'
import type {
  EmailProviderAdapter,
  EmailSendResult,
} from '@/core/contracts/adapters'
import { BRAND } from '@/core/config/brand'

export interface GmailConfig {
  user: string
  appPassword: string
  from: string
}

export function getGmailConfig(): GmailConfig | null {
  const user = process.env.GMAIL_USER?.trim()
  const appPassword = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '')
  if (!user || !appPassword) return null
  const from = process.env.EMAIL_FROM?.trim() || `${BRAND.name} <${user}>`
  return { user, appPassword, from }
}

/**
 * Gmail SMTP adapter using Google App Passwords.
 * Credentials are strictly server-only (never NEXT_PUBLIC_*).
 */
export class GmailSmtpAdapter implements EmailProviderAdapter {
  readonly id = 'gmail'
  private readonly config: GmailConfig

  constructor(config: GmailConfig) {
    this.config = config
  }

  private createTransport() {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: this.config.user,
        pass: this.config.appPassword,
      },
    })
  }

  async verify(): Promise<{ ok: boolean; message: string }> {
    try {
      const transporter = this.createTransport()
      await transporter.verify()
      return { ok: true, message: `Connected to Gmail SMTP as ${this.config.user}` }
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error
            ? `Gmail SMTP verification failed: ${err.message}`
            : 'Gmail SMTP verification failed.',
      }
    }
  }

  async send(input: {
    to: string
    subject: string
    html: string
  }): Promise<EmailSendResult> {
    try {
      const transporter = this.createTransport()
      const info = await transporter.sendMail({
        from: this.config.from,
        to: input.to,
        subject: input.subject,
        html: input.html,
      })
      return {
        id: info.messageId || `gmail_${Date.now()}`,
        status: 'sent',
        provider: this.id,
        html: input.html,
      }
    } catch (err) {
      return {
        id: `gmail_err_${Date.now()}`,
        status: 'failed',
        provider: this.id,
        html: input.html,
        message:
          err instanceof Error
            ? err.message
            : 'Failed to deliver email via Gmail SMTP.',
      }
    }
  }
}
