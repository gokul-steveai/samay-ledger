'use client'

import { create } from 'zustand'
import { createDefaultSettings } from '@/core/config/defaults'
import { BRAND } from '@/core/config/brand'
import { TabSyncAdapter } from '@/adapters/sync/broadcast'
import {
  LedgerBackupSchema,
  type DateKey,
  type DigestLog,
  type LeaveAuditLog,
  type LeaveBalances,
  type LeaveEntry,
  type LeaveType,
  type LedgerBackup,
  type SettingsProfile,
  type TimeSession,
  type WidgetLayoutItem,
} from '@/core/schemas/domain'
import {
  applyLeaveBalanceTx,
  countLeaveDays,
  DEFAULT_LEAVE_BALANCES,
} from '@/core/utils/leaveBalance'
import {
  addDays,
  createId,
  getTodayKey,
  getWeekStartKey,
} from '@/core/utils/date'
import { eventBus } from '@/core/utils/eventBus'

let tabSync: TabSyncAdapter | null = null
let cloudPushTimer: ReturnType<typeof setTimeout> | null = null
let tabSubscribed = false

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'error'

function getTabSync(): TabSyncAdapter {
  if (!tabSync) tabSync = new TabSyncAdapter()
  return tabSync
}

export interface OrganizationHolidayItem {
  id: string
  holidayDate: DateKey
  name: string
}

export interface ChronoState {
  hydrated: boolean
  cloudReady: boolean
  syncStatus: CloudSyncStatus
  syncError: string | null
  sessions: TimeSession[]
  leaves: LeaveEntry[]
  holidays: OrganizationHolidayItem[]
  leaveBalances: LeaveBalances
  leaveAuditLogs: LeaveAuditLog[]
  digestLogs: DigestLog[]
  settings: SettingsProfile
  activeWeekStartKey: DateKey
  selectedDateKey: DateKey | null
  commandOpen: boolean
  themeStudioOpen: boolean
  lastDeletedSession: TimeSession | null

  // Navigation
  shiftWeek: (deltaWeeks: number) => void
  jumpToToday: () => void
  selectDate: (key: DateKey | null) => void
  setCommandOpen: (open: boolean) => void
  setThemeStudioOpen: (open: boolean) => void

  // Sessions & Live Timer
  checkInNow: (dateKey?: DateKey, category?: string, title?: string) => Promise<TimeSession>
  startFromSpecificTime: (input: {
    dateKey: DateKey
    startTime: string // "HH:MM"
    endTime?: string // optional "HH:MM" (omit to run live)
    category?: string
    title?: string
    billable?: boolean
  }) => Promise<TimeSession>
  checkOutLive: () => Promise<TimeSession | null>
  addSession: (input: {
    dateKey: DateKey
    durationMinutes: number
    title: string
    category: string
    billable?: boolean
    notes?: string
    source?: TimeSession['source']
    startAt?: number
  }) => Promise<TimeSession>
  updateSession: (session: TimeSession) => Promise<void>
  deleteSession: (id: string) => Promise<TimeSession | null>
  restoreLastDeletedSession: () => Promise<void>
  markDayOff: (dateKey: DateKey, hoursCredited: number, note?: string) => Promise<LeaveEntry>

  // Leaves
  adjustLeaveBalance: (
    leaveType: LeaveType,
    deltaDays: number,
    reason: string,
  ) => { ok: boolean; error?: string }
  addLeave: (input: Omit<LeaveEntry, 'id' | 'updatedAt'>) => Promise<LeaveEntry>
  deleteLeave: (id: string) => Promise<void>

  // Digests
  recordDigestLog: (log: Omit<DigestLog, 'id'>) => Promise<void>

  // Settings & Customization
  updateSettings: (patch: Partial<SettingsProfile>) => Promise<void>
  updateWidgets: (widgets: WidgetLayoutItem[]) => Promise<void>
  resetAllData: () => Promise<void>

  // Backup / Restore & PostgreSQL Sync
  clearSessionData: () => void
  buildBackup: () => LedgerBackup
  importBackup: (rawJson: unknown) => Promise<{ sessions: number; leaves: number }>
  pushToCloud: () => Promise<{ ok: boolean; sessions?: number; leaves?: number; error?: string }>
  pullFromCloud: () => Promise<{ ok: boolean; sessions?: number; leaves?: number; error?: string }>
}

const initialToday = '2026-01-01'

export const useChronoStore = create<ChronoState>((set, get) => {
  const scheduleCloudPush = () => {
    if (typeof window === 'undefined' || !get().cloudReady) return
    if (cloudPushTimer) clearTimeout(cloudPushTimer)
    set({ syncStatus: 'syncing', syncError: null })
    cloudPushTimer = setTimeout(() => {
      cloudPushTimer = null
      void get().pushToCloud()
    }, 350)
  }

  const ensureTabSync = () => {
    if (typeof window === 'undefined' || tabSubscribed) return
    tabSubscribed = true
    getTabSync().subscribe(() => {
      if (get().cloudReady) {
        void get().pullFromCloud()
      }
    })
  }

  return {
    hydrated: false,
    cloudReady: false,
    syncStatus: 'idle',
    syncError: null,
    sessions: [],
    leaves: [],
    holidays: [],
    leaveBalances: { ...DEFAULT_LEAVE_BALANCES },
    leaveAuditLogs: [],
    digestLogs: [],
    settings: createDefaultSettings(),
    activeWeekStartKey: getWeekStartKey(initialToday, 1),
    selectedDateKey: null,
    commandOpen: false,
    themeStudioOpen: false,
    lastDeletedSession: null,

    shiftWeek(deltaWeeks) {
      set((s) => ({
        activeWeekStartKey: addDays(s.activeWeekStartKey, deltaWeeks * 7),
      }))
    },

    jumpToToday() {
      const today = getTodayKey()
      const { settings } = get()
      set({
        activeWeekStartKey: getWeekStartKey(today, settings.weekStartsOn),
        selectedDateKey: today,
      })
    },

    selectDate(key) {
      set({ selectedDateKey: key })
    },

    setCommandOpen(open) {
      set({ commandOpen: open })
    },

    setThemeStudioOpen(open) {
      set({ themeStudioOpen: open })
    },

    async checkInNow(dateKey, category, title) {
      const now = Date.now()
      const key = dateKey ?? getTodayKey()
      if (key > getTodayKey()) {
        throw new Error('Cannot start a session on a future date.')
      }
      const existingLive = get().sessions.find((s) => s.endAt === null)
      if (existingLive) return existingLive

      const { settings } = get()
      const session: TimeSession = {
        id: createId(),
        dateKey: key,
        startAt: now,
        endAt: null,
        durationMinutes: 0,
        title: title?.trim() || 'Live focus session',
        category: category ?? settings.categories[0] ?? 'Deep Work',
        tags: [],
        source: 'live',
        billable: false,
        notes: '',
        updatedAt: now,
      }
      set((s) => ({ sessions: [session, ...s.sessions] }))
      scheduleCloudPush()
      getTabSync().broadcast('timer.changed')
      eventBus.emit('session.started', { session })
      return session
    },

    async startFromSpecificTime(input) {
      if (input.dateKey > getTodayKey()) {
        throw new Error('Cannot add time for a future date.')
      }
      const [sh = 9, sm = 0] = input.startTime.split(':').map(Number)
      const parts = input.dateKey.split('-').map(Number)
      const y = parts[0] ?? 2026
      const m = parts[1] ?? 1
      const d = parts[2] ?? 1
      const startDate = new Date(y, m - 1, d, sh, sm, 0, 0)
      const startAt = startDate.getTime()
      const now = Date.now()
      const category = input.category ?? get().settings.categories[0] ?? 'Deep Work'

      let endAt: number | null = null
      let durationMinutes = 0

      if (input.endTime && input.endTime.trim().length > 0) {
        const [eh = 17, em = 0] = input.endTime.split(':').map(Number)
        const endDate = new Date(y, m - 1, d, eh, em, 0, 0)
        if (endDate.getTime() <= startAt) {
          endDate.setDate(endDate.getDate() + 1)
        }
        endAt = endDate.getTime()
        durationMinutes = Math.max(1, Math.round((endAt - startAt) / 60000))
      } else {
        const existingLive = get().sessions.find((s) => s.endAt === null)
        if (existingLive) {
          await get().checkOutLive()
        }
      }

      const session: TimeSession = {
        id: createId(),
        dateKey: input.dateKey,
        startAt,
        endAt,
        durationMinutes,
        title:
          input.title?.trim() ||
          (endAt ? `${category} session` : `Live from ${input.startTime}`),
        category,
        tags: [],
        source: endAt ? 'manual' : 'live',
        billable: input.billable ?? false,
        notes: '',
        updatedAt: now,
      }
      set((s) => ({ sessions: [session, ...s.sessions] }))
      scheduleCloudPush()
      getTabSync().broadcast('timer.changed')
      eventBus.emit(endAt ? 'session.saved' : 'session.started', { session })
      return session
    },

    async checkOutLive() {
      const live = get().sessions.find((s) => s.endAt === null)
      if (!live) return null
      const now = Date.now()
      const durationMinutes = Math.max(1, Math.round((now - live.startAt) / 60000))
      const completed: TimeSession = {
        ...live,
        endAt: now,
        durationMinutes,
        updatedAt: now,
      }
      set((s) => ({
        sessions: s.sessions.map((item) => (item.id === live.id ? completed : item)),
      }))
      scheduleCloudPush()
      getTabSync().broadcast('timer.changed')
      eventBus.emit('session.completed', { session: completed })
      return completed
    },

    async addSession(input) {
      if (input.dateKey > getTodayKey()) {
        throw new Error('Cannot add time for a future date.')
      }
      const now = Date.now()
      const durationMinutes = Math.max(1, Math.round(input.durationMinutes))
      const startAt = input.startAt ?? now - durationMinutes * 60000
      const session: TimeSession = {
        id: createId(),
        dateKey: input.dateKey,
        startAt,
        endAt: startAt + durationMinutes * 60000,
        durationMinutes,
        title: input.title.trim() || `${input.category} session`,
        category: input.category,
        tags: [],
        source: input.source ?? 'manual',
        billable: input.billable ?? false,
        notes: input.notes ?? '',
        updatedAt: now,
      }
      set((s) => ({ sessions: [session, ...s.sessions] }))
      scheduleCloudPush()
      getTabSync().broadcast('ledger.changed')
      eventBus.emit('session.saved', { session })
      return session
    },

    async updateSession(session) {
      const updated = { ...session, updatedAt: Date.now() }
      set((s) => ({
        sessions: s.sessions.map((item) => (item.id === updated.id ? updated : item)),
      }))
      scheduleCloudPush()
      getTabSync().broadcast('ledger.changed')
      eventBus.emit('session.saved', { session: updated })
    },

    async deleteSession(id) {
      const target = get().sessions.find((s) => s.id === id) ?? null
      if (!target) return null
      set((s) => ({
        sessions: s.sessions.filter((item) => item.id !== id),
        lastDeletedSession: target,
      }))
      scheduleCloudPush()
      getTabSync().broadcast('ledger.changed')
      eventBus.emit('session.deleted', { id })
      return target
    },

    async restoreLastDeletedSession() {
      const target = get().lastDeletedSession
      if (!target) return
      set((s) => ({
        sessions: [target, ...s.sessions],
        lastDeletedSession: null,
      }))
      scheduleCloudPush()
      getTabSync().broadcast('ledger.changed')
      eventBus.emit('session.saved', { session: target })
    },

    async markDayOff(dateKey, hoursCredited, note = 'Marked off') {
      return get().addLeave({
        startDateKey: dateKey,
        endDateKey: dateKey,
        type: 'pto',
        hoursCredited,
        note,
      })
    },

    adjustLeaveBalance(leaveType, deltaDays, reason) {
      const result = applyLeaveBalanceTx({
        balances: get().leaveBalances,
        leaveType,
        action: deltaDays >= 0 ? 'credit' : 'debit',
        deltaDays,
        reason,
      })
      if (!result.ok || !result.audit) {
        return { ok: false, error: result.error }
      }
      const nextLogs = [result.audit, ...get().leaveAuditLogs]
      set({ leaveBalances: result.balances, leaveAuditLogs: nextLogs })
      scheduleCloudPush()
      getTabSync().broadcast('ledger.changed')
      return { ok: true }
    },

    async addLeave(input) {
      if (input.type === 'holiday') {
        throw new Error('Only an Admin can add organization holidays from the Admin panel.')
      }
      const overlapping = get().leaves.find(
        (l) => l.startDateKey <= input.endDateKey && l.endDateKey >= input.startDateKey,
      )
      if (overlapping) {
        throw new Error(
          overlapping.startDateKey === overlapping.endDateKey
            ? `Leave is already applied for ${overlapping.startDateKey}.`
            : `Leave overlaps an existing entry (${overlapping.startDateKey} to ${overlapping.endDateKey}).`,
        )
      }
      const entry: LeaveEntry = {
        id: createId(),
        ...input,
        updatedAt: Date.now(),
      }
      const days = countLeaveDays(input.startDateKey, input.endDateKey, input.type)
      const tx = applyLeaveBalanceTx({
        balances: get().leaveBalances,
        leaveType: input.type,
        action: 'apply',
        deltaDays: -days,
        leaveEntryId: entry.id,
        reason: input.note || `Applied ${days}d ${input.type.replace('_', ' ')}`,
      })
      if (!tx.ok || !tx.audit) {
        throw new Error(tx.error ?? 'Insufficient leave balance.')
      }
      const nextLogs = [tx.audit, ...get().leaveAuditLogs]
      set((s) => ({
        leaves: [entry, ...s.leaves],
        leaveBalances: tx.balances,
        leaveAuditLogs: nextLogs,
      }))
      scheduleCloudPush()
      getTabSync().broadcast('ledger.changed')
      eventBus.emit('leave.saved', { entry })
      return entry
    },

    async deleteLeave(id) {
      const existing = get().leaves.find((l) => l.id === id)
      if (!existing) return
      const refundDays = countLeaveDays(
        existing.startDateKey,
        existing.endDateKey,
        existing.type,
      )
      const tx = applyLeaveBalanceTx({
        balances: get().leaveBalances,
        leaveType: existing.type,
        action: 'cancel',
        deltaDays: existing.type === 'holiday' ? 0 : refundDays,
        leaveEntryId: existing.id,
        reason: `Cancelled ${refundDays}d ${existing.type.replace('_', ' ')}`,
      })
      const nextLogs = tx.audit ? [tx.audit, ...get().leaveAuditLogs] : get().leaveAuditLogs
      set((s) => ({
        leaves: s.leaves.filter((l) => l.id !== id),
        leaveBalances: tx.balances,
        leaveAuditLogs: nextLogs,
      }))
      scheduleCloudPush()
      getTabSync().broadcast('ledger.changed')
      eventBus.emit('leave.deleted', { id })
    },

    async recordDigestLog(input) {
      const log: DigestLog = { id: createId(), ...input }
      set((s) => ({ digestLogs: [log, ...s.digestLogs] }))
      scheduleCloudPush()
    },

    async updateSettings(patch) {
      const current = get().settings
      const next: SettingsProfile = {
        ...current,
        ...patch,
        updatedAt: Date.now(),
      }
      set({
        settings: next,
        activeWeekStartKey:
          patch.weekStartsOn !== undefined && patch.weekStartsOn !== current.weekStartsOn
            ? getWeekStartKey(get().selectedDateKey ?? getTodayKey(), patch.weekStartsOn)
            : get().activeWeekStartKey,
      })
      scheduleCloudPush()
      getTabSync().broadcast('ledger.changed')
      eventBus.emit('settings.updated', { settings: next })
    },

    async updateWidgets(widgets) {
      await get().updateSettings({ widgets })
    },

    async resetAllData() {
      const fresh = createDefaultSettings()
      const today = getTodayKey()
      set({
        sessions: [],
        leaves: [],
        digestLogs: [],
        settings: fresh,
        activeWeekStartKey: getWeekStartKey(today, fresh.weekStartsOn),
        selectedDateKey: today,
        lastDeletedSession: null,
      })
      scheduleCloudPush()
      getTabSync().broadcast('ledger.changed')
    },

    clearSessionData() {
      if (cloudPushTimer) {
        clearTimeout(cloudPushTimer)
        cloudPushTimer = null
      }
      set({
        hydrated: false,
        cloudReady: false,
        syncStatus: 'idle',
        syncError: null,
        sessions: [],
        leaves: [],
        holidays: [],
        leaveBalances: { ...DEFAULT_LEAVE_BALANCES },
        leaveAuditLogs: [],
        digestLogs: [],
        lastDeletedSession: null,
      })
    },

    buildBackup() {
      const { sessions, leaves, leaveBalances, leaveAuditLogs, digestLogs, settings } = get()
      return {
        schemaVersion: BRAND.schemaVersion,
        exportedAt: Date.now(),
        app: BRAND.name,
        sessions,
        leaves,
        leaveBalances,
        leaveAuditLogs,
        digestLogs,
        settings,
      }
    },

    async importBackup(rawJson) {
      const parsed = LedgerBackupSchema.parse(rawJson)
      const today = getTodayKey()
      set({
        sessions: parsed.sessions,
        leaves: parsed.leaves,
        digestLogs: parsed.digestLogs,
        settings: parsed.settings,
        activeWeekStartKey: getWeekStartKey(today, parsed.settings.weekStartsOn),
      })
      scheduleCloudPush()
      getTabSync().broadcast('ledger.changed')
      eventBus.emit('data.imported', {
        sessionCount: parsed.sessions.length,
        leaveCount: parsed.leaves.length,
      })
      return {
        sessions: parsed.sessions.length,
        leaves: parsed.leaves.length,
      }
    },

    async pushToCloud() {
      try {
        set({ syncStatus: 'syncing', syncError: null })
        const backup = get().buildBackup()
        const res = await fetch('/api/ledger/sync', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(backup),
        })
        const data = (await res.json()) as {
          ok?: boolean
          sessions?: number
          leaves?: number
          error?: string
        }
        if (!res.ok) {
          const message = data.error ?? 'Failed to sync to PostgreSQL.'
          set({ syncStatus: 'error', syncError: message })
          return { ok: false, error: message }
        }
        set({ syncStatus: 'synced', syncError: null })
        return { ok: true, sessions: data.sessions, leaves: data.leaves }
      } catch {
        const message = 'Network error while syncing to database.'
        set({ syncStatus: 'error', syncError: message })
        return { ok: false, error: message }
      }
    },

    async pullFromCloud() {
      ensureTabSync()
      try {
        set({ syncStatus: 'syncing', syncError: null })
        const res = await fetch('/api/ledger/sync', { cache: 'no-store' })
        const data = (await res.json()) as {
          sessions?: TimeSession[]
          leaves?: LeaveEntry[]
          holidays?: OrganizationHolidayItem[]
          workPolicy?: {
            timezone: string
            weekStartsOn: 0 | 1
            weekdayTargets: SettingsProfile['weekdayTargets']
          } | null
          leaveBalances?: LeaveBalances
          leaveAuditLogs?: LeaveAuditLog[]
          digestLogs?: DigestLog[]
          settings?: SettingsProfile | null
          error?: string
        }
        if (!res.ok) {
          const message = data.error ?? 'Failed to load from PostgreSQL.'
          set({ hydrated: true, syncStatus: 'error', syncError: message })
          return { ok: false, error: message }
        }
        const today = getTodayKey()
        const nextSessions = data.sessions ?? []
        const nextLeaves = data.leaves ?? []
        const nextHolidays = data.holidays ?? []
        const nextBalances = data.leaveBalances ?? { ...DEFAULT_LEAVE_BALANCES }
        const nextAuditLogs = data.leaveAuditLogs ?? []
        const nextDigests = (data.digestLogs ?? []).sort((a, b) => b.sentAt - a.sentAt)
        const baseSettings = data.settings ?? createDefaultSettings()
        const nextSettings: SettingsProfile = data.workPolicy
          ? {
              ...baseSettings,
              timezone: data.workPolicy.timezone,
              weekStartsOn: data.workPolicy.weekStartsOn,
              weekdayTargets: data.workPolicy.weekdayTargets,
            }
          : baseSettings
        set({
          hydrated: true,
          cloudReady: true,
          syncStatus: 'synced',
          syncError: null,
          sessions: nextSessions,
          leaves: nextLeaves,
          holidays: nextHolidays,
          leaveBalances: nextBalances,
          leaveAuditLogs: nextAuditLogs,
          digestLogs: nextDigests,
          settings: nextSettings,
          activeWeekStartKey: getWeekStartKey(today, nextSettings.weekStartsOn),
          selectedDateKey: get().selectedDateKey ?? today,
        })
        return { ok: true, sessions: nextSessions.length, leaves: nextLeaves.length }
      } catch {
        const message = 'Network error while loading from database.'
        set({ hydrated: true, syncStatus: 'error', syncError: message })
        return { ok: false, error: message }
      }
    },
  }
})
