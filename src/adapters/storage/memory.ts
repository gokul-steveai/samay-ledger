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

/** In-memory adapter used for deterministic unit tests and SSR-safe initialization. */
export class MemoryStorageAdapter implements LedgerStorageAdapter {
  readonly id = 'memory'
  private sessions = new Map<string, TimeSession>()
  private leaves = new Map<string, LeaveEntry>()
  private digestLogs = new Map<string, DigestLog>()
  private settings: SettingsProfile | null = null

  async loadSnapshot(): Promise<LedgerSnapshot> {
    return {
      sessions: Array.from(this.sessions.values()),
      leaves: Array.from(this.leaves.values()),
      digestLogs: Array.from(this.digestLogs.values()),
      settings: this.settings,
    }
  }

  async saveSession(session: TimeSession): Promise<void> {
    this.sessions.set(session.id, session)
  }

  async deleteSession(id: string): Promise<void> {
    this.sessions.delete(id)
  }

  async saveLeave(entry: LeaveEntry): Promise<void> {
    this.leaves.set(entry.id, entry)
  }

  async deleteLeave(id: string): Promise<void> {
    this.leaves.delete(id)
  }

  async saveDigestLog(log: DigestLog): Promise<void> {
    this.digestLogs.set(log.id, log)
  }

  async saveSettings(settings: SettingsProfile): Promise<void> {
    this.settings = settings
  }

  async replaceAll(backup: LedgerBackup): Promise<void> {
    await this.clearAll()
    for (const s of backup.sessions) this.sessions.set(s.id, s)
    for (const l of backup.leaves) this.leaves.set(l.id, l)
    for (const d of backup.digestLogs) this.digestLogs.set(d.id, d)
    this.settings = backup.settings
  }

  async clearAll(): Promise<void> {
    this.sessions.clear()
    this.leaves.clear()
    this.digestLogs.clear()
    this.settings = null
  }
}
