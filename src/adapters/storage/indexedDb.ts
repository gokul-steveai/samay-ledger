import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { BRAND } from '@/core/config/brand'
import type {
  LedgerSnapshot,
  LedgerStorageAdapter,
} from '@/core/contracts/adapters'
import type {
  DigestLog,
  LeaveEntry,
  LedgerBackup,
  SettingsProfile,
  TimeSession,
} from '@/core/schemas/domain'

interface ChronoDbSchema extends DBSchema {
  sessions: {
    key: string
    value: TimeSession
    indexes: { 'by-dateKey': string }
  }
  leaves: {
    key: string
    value: LeaveEntry
  }
  digestLogs: {
    key: string
    value: DigestLog
  }
  settings: {
    key: string
    value: SettingsProfile
  }
}

export class IndexedDbStorageAdapter implements LedgerStorageAdapter {
  readonly id = 'indexeddb'
  private dbPromise: Promise<IDBPDatabase<ChronoDbSchema>> | null = null

  private getDb(): Promise<IDBPDatabase<ChronoDbSchema>> {
    if (typeof window === 'undefined') {
      throw new Error('IndexedDB is only available in the browser.')
    }
    if (!this.dbPromise) {
      this.dbPromise = openDB<ChronoDbSchema>(
        BRAND.storageDbName,
        BRAND.storageDbVersion,
        {
          upgrade(db) {
            if (!db.objectStoreNames.contains('sessions')) {
              const store = db.createObjectStore('sessions', { keyPath: 'id' })
              store.createIndex('by-dateKey', 'dateKey')
            }
            if (!db.objectStoreNames.contains('leaves')) {
              db.createObjectStore('leaves', { keyPath: 'id' })
            }
            if (!db.objectStoreNames.contains('digestLogs')) {
              db.createObjectStore('digestLogs', { keyPath: 'id' })
            }
            if (!db.objectStoreNames.contains('settings')) {
              db.createObjectStore('settings', { keyPath: 'id' })
            }
          },
        },
      )
    }
    return this.dbPromise
  }

  async loadSnapshot(): Promise<LedgerSnapshot> {
    const db = await this.getDb()
    const [sessions, leaves, digestLogs, settings] = await Promise.all([
      db.getAll('sessions'),
      db.getAll('leaves'),
      db.getAll('digestLogs'),
      db.get('settings', 'default'),
    ])
    return {
      sessions,
      leaves,
      digestLogs,
      settings: settings ?? null,
    }
  }

  async saveSession(session: TimeSession): Promise<void> {
    const db = await this.getDb()
    await db.put('sessions', session)
  }

  async deleteSession(id: string): Promise<void> {
    const db = await this.getDb()
    await db.delete('sessions', id)
  }

  async saveLeave(entry: LeaveEntry): Promise<void> {
    const db = await this.getDb()
    await db.put('leaves', entry)
  }

  async deleteLeave(id: string): Promise<void> {
    const db = await this.getDb()
    await db.delete('leaves', id)
  }

  async saveDigestLog(log: DigestLog): Promise<void> {
    const db = await this.getDb()
    await db.put('digestLogs', log)
  }

  async saveSettings(settings: SettingsProfile): Promise<void> {
    const db = await this.getDb()
    await db.put('settings', settings)
  }

  async replaceAll(backup: LedgerBackup): Promise<void> {
    const db = await this.getDb()
    const tx = db.transaction(
      ['sessions', 'leaves', 'digestLogs', 'settings'],
      'readwrite',
    )
    await Promise.all([
      tx.objectStore('sessions').clear(),
      tx.objectStore('leaves').clear(),
      tx.objectStore('digestLogs').clear(),
      tx.objectStore('settings').clear(),
    ])
    for (const s of backup.sessions) await tx.objectStore('sessions').put(s)
    for (const l of backup.leaves) await tx.objectStore('leaves').put(l)
    for (const d of backup.digestLogs) await tx.objectStore('digestLogs').put(d)
    await tx.objectStore('settings').put(backup.settings)
    await tx.done
  }

  async clearAll(): Promise<void> {
    const db = await this.getDb()
    const tx = db.transaction(
      ['sessions', 'leaves', 'digestLogs', 'settings'],
      'readwrite',
    )
    await Promise.all([
      tx.objectStore('sessions').clear(),
      tx.objectStore('leaves').clear(),
      tx.objectStore('digestLogs').clear(),
      tx.objectStore('settings').clear(),
    ])
    await tx.done
  }
}

export function createDefaultStorageAdapter(): LedgerStorageAdapter {
  return new IndexedDbStorageAdapter()
}
