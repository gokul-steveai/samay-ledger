import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { getPool } from '@/lib/db'
import * as schema from './schema'

export type AppDatabase = NodePgDatabase<typeof schema>

const globalForDrizzle = globalThis as unknown as {
  __chronoDrizzle?: AppDatabase
}

export function getDb(): AppDatabase {
  if (!globalForDrizzle.__chronoDrizzle) {
    globalForDrizzle.__chronoDrizzle = drizzle(getPool(), { schema })
  }
  return globalForDrizzle.__chronoDrizzle
}

export { schema }
