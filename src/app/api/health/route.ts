import { NextResponse } from 'next/server'
import { BRAND } from '@/core/config/brand'
import { ROOT_ADMIN_EMAIL } from '@/core/config/rbac'
import { getGmailConfig } from '@/adapters/email/gmail'
import { getPool, isDatabaseConfigured } from '@/lib/db'

export async function GET() {
  const emailProvider = process.env.EMAIL_PROVIDER || 'preview'
  const dbConfigured = isDatabaseConfigured()
  let dbConnected = false

  if (dbConfigured) {
    try {
      await getPool().query('SELECT 1')
      dbConnected = true
    } catch {
      dbConnected = false
    }
  }

  return NextResponse.json({
    ok: true,
    app: BRAND.name,
    database: dbConfigured ? 'postgres' : 'local-only',
    dbConfigured,
    dbConnected,
    rootAdminEmail: ROOT_ADMIN_EMAIL,
    aiProvider: process.env.AI_PROVIDER || 'offline',
    aiConfigured: Boolean(
      process.env.GEMINI_API_KEY ||
        process.env.OPENAI_API_KEY ||
        process.env.ANTHROPIC_API_KEY,
    ),
    emailProvider,
    emailConfigured: emailProvider === 'gmail' && Boolean(getGmailConfig()),
    timestamp: new Date().toISOString(),
  })
}
