'use client'

import Link from 'next/link'
import { Download, Palette, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { ROUTES } from '@/core/config/constants'
import { ROLE_LABELS } from '@/core/config/rbac'
import type { WeekdayTargets } from '@/core/schemas/domain'
import { useAuthStore } from '@/stores/useAuthStore'
import { useChronoStore } from '@/stores/useChronoStore'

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
  const settings = useChronoStore((state) => state.settings)
  const setThemeStudioOpen = useChronoStore((state) => state.setThemeStudioOpen)
  const buildBackup = useChronoStore((state) => state.buildBackup)
  const authUser = useAuthStore((state) => state.user)
  const canManage = useAuthStore((state) => state.can('members:manage'))
  const canExport = useAuthStore((state) => state.can('data:export'))

  const handleExport = () => {
    const backup = buildBackup()
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `chrono-atelier-export-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
    toast.success('Exported your data as JSON')
  }

  return (
    <div className="space-y-4">
      <div className="chrono-card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold" style={{ color: 'var(--ink)' }}>
            Personal Preferences
          </h1>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            Customize your workspace theme and review your assigned working schedule.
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

      {/* Read-only Assigned Schedule */}
      <div className="chrono-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Assigned Working Schedule
            </h2>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              Set by your organization HR Admin policy.
            </p>
          </div>
          {canManage && (
            <Link
              href={`${ROUTES.ADMIN}?tab=policies`}
              className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <ShieldCheck className="h-3.5 w-3.5" /> Edit Org Policy
            </Link>
          )}
        </div>
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2.5">
          {DAYS.map(({ key, label }) => (
            <div
              key={key}
              className="rounded-xl border px-3 py-2 text-center"
              style={{
                background: 'var(--surface-elevated)',
                borderColor: 'var(--border)',
              }}
            >
              <p
                className="text-[10px] uppercase font-semibold"
                style={{ color: 'var(--ink-muted)' }}
              >
                {label}
              </p>
              <p
                className="font-mono-tabular text-sm font-semibold mt-0.5"
                style={{ color: 'var(--ink)' }}
              >
                {settings.weekdayTargets[key]}h
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Account Summary */}
      {authUser && (
        <div className="chrono-card flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Account
            </h2>
            <p className="font-mono-tabular text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              {authUser.name} · {authUser.email}
            </p>
          </div>
          <span
            className="rounded-full border px-2.5 py-1 font-mono-tabular text-[11px] uppercase"
            style={{
              borderColor: 'var(--border-strong)',
              background: 'var(--surface-elevated)',
              color: 'var(--ink)',
            }}
          >
            {ROLE_LABELS[authUser.role]}
          </span>
        </div>
      )}

      {/* Personal Data Export */}
      <div className="chrono-card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Export My Data
          </h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
            Download a personal JSON copy of your logged hours and leave history.
          </p>
        </div>
        <button
          type="button"
          disabled={!canExport}
          onClick={handleExport}
          className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium cursor-pointer disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" /> Export JSON
        </button>
      </div>
    </div>
  )
}
