'use client'

import { useRef, useState } from 'react'
import { CloudDownload, CloudUpload, Download, Palette, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { SCHEDULE_PRESETS } from '@/core/config/defaults'
import { ALL_ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS, type Role } from '@/core/config/rbac'
import type { WeekdayTargets } from '@/core/schemas/domain'
import { useChronoStore } from '@/stores/useChronoStore'
import { useAuthStore } from '@/stores/useAuthStore'

const DAYS: Array<{ key: keyof WeekdayTargets; label: string }> = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
]

export default function SettingsPage() {
  const settings = useChronoStore((s) => s.settings)
  const updateSettings = useChronoStore((s) => s.updateSettings)
  const setThemeStudioOpen = useChronoStore((s) => s.setThemeStudioOpen)
  const buildBackup = useChronoStore((s) => s.buildBackup)
  const importBackup = useChronoStore((s) => s.importBackup)
  const pushToCloud = useChronoStore((s) => s.pushToCloud)
  const pullFromCloud = useChronoStore((s) => s.pullFromCloud)
  const resetAllData = useChronoStore((s) => s.resetAllData)
  const [syncing, setSyncing] = useState(false)
  const authUser = useAuthStore((s) => s.user)
  const members = useAuthStore((s) => s.members)
  const changeMemberRole = useAuthStore((s) => s.changeMemberRole)
  const canManageMembers = useAuthStore((s) => s.can('members:manage'))
  const canManageSettings = useAuthStore((s) => s.can('settings:manage'))
  const canExport = useAuthStore((s) => s.can('data:export'))
  const canReset = useAuthStore((s) => s.can('data:reset'))
  const fileRef = useRef<HTMLInputElement | null>(null)

  const handleExport = () => {
    const backup = buildBackup()
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `chrono-atelier-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Exported JSON backup')
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const json: unknown = JSON.parse(text)
      const res = await importBackup(json)
      toast.success(`Restored ${res.sessions} sessions & ${res.leaves} leave entries`)
    } catch {
      toast.error('Invalid backup file')
    } finally {
      e.target.value = ''
    }
  }

  return (
    <div className="space-y-4">
      <div className="chrono-card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold">Settings &amp; Customization</h1>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            Configure schedules, targets, themes, widgets, and data backups.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setThemeStudioOpen(true)}
          className="chrono-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer"
        >
          <Palette className="h-3.5 w-3.5" /> Open Theme Studio
        </button>
      </div>

      {/* Schedule Presets */}
      <div className="chrono-card">
        <h2 className="text-sm font-semibold mb-3">Weekday Targets</h2>
        <div className="flex flex-wrap gap-2 mb-4">
          {SCHEDULE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                void updateSettings({ weekdayTargets: p.targets, onboarded: true })
                toast.success(`Applied ${p.name}`)
              }}
              className="chrono-btn-ghost px-3 py-1.5 text-xs cursor-pointer"
            >
              {p.name}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2.5">
          {DAYS.map(({ key, label }) => (
            <label key={key} className="block">
              <span className="text-[10px] uppercase font-semibold block mb-1" style={{ color: 'var(--ink-muted)' }}>
                {label}
              </span>
              <input
                type="number"
                min={0}
                max={24}
                step={0.5}
                disabled={!canManageSettings}
                value={settings.weekdayTargets[key]}
                onChange={(e) => {
                  const val = Math.max(0, Math.min(24, Number(e.target.value) || 0))
                  void updateSettings({
                    weekdayTargets: { ...settings.weekdayTargets, [key]: val },
                  })
                }}
                className="w-full rounded-xl border px-2.5 py-2 font-mono-tabular text-xs outline-none disabled:opacity-50"
                style={{ background: 'var(--canvas)', borderColor: 'var(--border)', color: 'var(--ink)' }}
              />
            </label>
          ))}
        </div>
      </div>

      {/* RBAC & Team Members */}
      <div className="chrono-card">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Access Control (RBAC)
            </h2>
          </div>
          <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {authUser ? `${authUser.email} · ${ROLE_LABELS[authUser.role]}` : 'Local solo mode (owner)'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mb-4">
          {ALL_ROLES.map((r) => (
            <div
              key={r}
              className="rounded-lg border p-3"
              style={{ borderColor: 'var(--border)', background: 'var(--canvas)' }}
            >
              <p className="font-mono-tabular text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                {ROLE_LABELS[r]}
              </p>
              <p className="text-[11px] mt-1" style={{ color: 'var(--ink-muted)' }}>
                {ROLE_DESCRIPTIONS[r]}
              </p>
            </div>
          ))}
        </div>

        {canManageMembers && members.length > 0 && (
          <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
            <p className="text-[10px] font-mono-tabular uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
              Workspace Members
            </p>
            {members.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
                style={{ borderColor: 'var(--border)', background: 'var(--canvas)' }}
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate" style={{ color: 'var(--ink)' }}>{m.name}</p>
                  <p className="font-mono-tabular text-[11px] truncate" style={{ color: 'var(--ink-muted)' }}>{m.email}</p>
                </div>
                <select
                  value={m.role}
                  onChange={async (e) => {
                    const next = e.target.value as Role
                    const res = await changeMemberRole(m.email, next)
                    if (res.ok) toast.success(`${m.name} → ${ROLE_LABELS[next]}`)
                    else toast.error(res.error ?? 'Failed to update role')
                  }}
                  className="rounded-lg border px-2 py-1 text-xs outline-none"
                  style={{ background: 'var(--surface-elevated)', borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Data Ownership */}
      <div className="chrono-card space-y-3">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Data &amp; Database Sync
          </h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
            {authUser
              ? 'Push your local IndexedDB entries to PostgreSQL, or pull your saved database data down.'
              : 'Sign in first to sync local IndexedDB entries with PostgreSQL.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={!authUser || syncing}
            onClick={async () => {
              setSyncing(true)
              const res = await pushToCloud()
              setSyncing(false)
              if (res.ok) toast.success(`Synced ${res.sessions ?? 0} sessions and ${res.leaves ?? 0} leaves to PostgreSQL`)
              else toast.error(res.error ?? 'Sync failed')
            }}
            className="chrono-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer disabled:opacity-40"
          >
            <CloudUpload className="h-3.5 w-3.5" /> {syncing ? 'Syncing...' : 'Sync to Database'}
          </button>
          <button
            type="button"
            disabled={!authUser || syncing}
            onClick={async () => {
              setSyncing(true)
              const res = await pullFromCloud()
              setSyncing(false)
              if (res.ok) toast.success(`Loaded ${res.sessions ?? 0} sessions and ${res.leaves ?? 0} leaves from PostgreSQL`)
              else toast.error(res.error ?? 'Load failed')
            }}
            className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer disabled:opacity-40"
          >
            <CloudDownload className="h-3.5 w-3.5" /> Load from Database
          </button>
          <button
            type="button"
            disabled={!canExport}
            onClick={handleExport}
            className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON
          </button>
          <button
            type="button"
            disabled={!canManageSettings}
            onClick={() => fileRef.current?.click()}
            className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer disabled:opacity-40"
          >
            <Upload className="h-3.5 w-3.5" /> Import JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            onChange={(e) => void handleImport(e)}
            className="hidden"
          />
          {canReset && (
            <button
              type="button"
              onClick={async () => {
                await resetAllData()
                toast.success('All local data reset')
              }}
              className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer"
              style={{ color: 'var(--danger)' }}
            >
              <Trash2 className="h-3.5 w-3.5" /> Reset Local Data
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
