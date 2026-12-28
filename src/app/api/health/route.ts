import { NextResponse } from 'next/server'
import { BRAND } from '@/core/config/brand'
import { ROOT_ADMIN_EMAIL } from '@/core/config/rbac'
import { getGmailConfig } from '@/adapters/email/gmail'
import { getPool, isDatabaseConfigured } from '@/lib/db'

export async function GET() {
  const dbConfigured = isDatabaseConfigured()
  const emailConfigured = Boolean(getGmailConfig())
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
    database: 'postgres',
    dbConfigured,
    dbConnected,
    rootAdminEmail: ROOT_ADMIN_EMAIL,
    aiProvider: 'offline',
    aiConfigured: false,
    emailProvider: emailConfigured ? 'gmail' : 'preview',
    emailConfigured,
    timestamp: new Date().toISOString(),
  })
}
