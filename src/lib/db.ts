import pg from 'pg'

const globalForDb = globalThis as unknown as {
  __chronoPgPool?: pg.Pool
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0)
}

export function getPool(): pg.Pool {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured.')
  }

  if (!globalForDb.__chronoPgPool) {
    const useSsl =
      process.env.DATABASE_SSL === 'true' ||
      (!connectionString.includes('localhost') &&
        !connectionString.includes('127.0.0.1'))

    globalForDb.__chronoPgPool = new pg.Pool({
      connectionString,
      max: Number(process.env.DATABASE_POOL_MAX || 10),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      ssl: useSsl ? { rejectUnauthorized: true } : false,
    })
  }

  return globalForDb.__chronoPgPool
}
