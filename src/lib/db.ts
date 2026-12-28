import pg from 'pg'

const globalForDb = globalThis as unknown as {
  __chronoPgPool?: pg.Pool
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim())
}

function resolveSslConfig(connectionString: string): boolean | { rejectUnauthorized: boolean } {
  const isLocal =
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1')
  if (isLocal) return false

  const isSupabase =
    connectionString.includes('.supabase.co') ||
    connectionString.includes('.supabase.com')
  const hasCustomCa = Boolean(process.env.NODE_EXTRA_CA_CERTS?.trim())

  if (isSupabase && !hasCustomCa) {
    return { rejectUnauthorized: false }
  }
  return { rejectUnauthorized: true }
}

export function getPool(): pg.Pool {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured.')
  }

  if (!globalForDb.__chronoPgPool) {
    globalForDb.__chronoPgPool = new pg.Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      ssl: resolveSslConfig(connectionString),
    })
  }

  return globalForDb.__chronoPgPool
}
