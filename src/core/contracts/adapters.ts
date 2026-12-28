import type {
  DigestLog,
  LeaveEntry,
  LedgerBackup,
  SettingsProfile,
  TimeSession,
} from '@/core/schemas/domain'

export interface LedgerSnapshot {
  sessions: TimeSession[]
  leaves: LeaveEntry[]
  digestLogs: DigestLog[]
  settings: SettingsProfile | null
}

/**
 * Swappable storage contract.
 * UI and stores depend only on this interface, never directly on IndexedDB or remote APIs.
 */
export interface LedgerStorageAdapter {
  readonly id: string
  loadSnapshot(): Promise<LedgerSnapshot>
  saveSession(session: TimeSession): Promise<void>
  deleteSession(id: string): Promise<void>
  saveLeave(entry: LeaveEntry): Promise<void>
  deleteLeave(id: string): Promise<void>
  saveDigestLog(log: DigestLog): Promise<void>
  saveSettings(settings: SettingsProfile): Promise<void>
  replaceAll(backup: LedgerBackup): Promise<void>
  clearAll(): Promise<void>
}

export interface ParsedSessionDraft {
  title: string
  durationMinutes: number
  dateKey: string
  category: string
  billable: boolean
  notes: string
  confidence: 'high' | 'medium' | 'low'
  engine: string
}

export interface AiProviderAdapter {
  readonly id: string
  parseEntry(input: {
    text: string
    todayKey: string
    categories: string[]
  }): Promise<ParsedSessionDraft>
}

export interface EmailSendResult {
  id: string
  status: 'sent' | 'preview' | 'failed'
  provider: string
  html: string
  message?: string
}

export interface EmailProviderAdapter {
  readonly id: string
  send(input: {
    to: string
    subject: string
    html: string
  }): Promise<EmailSendResult>
}
