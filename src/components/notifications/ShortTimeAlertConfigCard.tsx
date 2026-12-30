'use client'

import { Play, Save } from 'lucide-react'
import { FIELD_STYLE } from '@/components/ui/fieldStyles'
import type { ShortTimeAlertConfig } from '@/modules/notifications/domain'

const WEEKDAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
] as const

interface ShortTimeAlertConfigCardProps {
  config: ShortTimeAlertConfig
  saving: boolean
  running: boolean
  onChange: (next: ShortTimeAlertConfig) => void
  onSave: () => void
  onRunNow: () => void
}

export function ShortTimeAlertConfigCard({
  config,
  saving,
  running,
  onChange,
  onSave,
  onRunNow,
}: ShortTimeAlertConfigCardProps) {
  const toggleDay = (day: number) => {
    const exists = config.scheduleDays.includes(day)
    if (exists && config.scheduleDays.length === 1) return
    const nextDays = exists
      ? config.scheduleDays.filter((item) => item !== day)
      : [...config.scheduleDays, day]
    onChange({ ...config, scheduleDays: nextDays })
  }

  return (
    <section className="chrono-card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Automatic Short-Time Alert Schedule
          </h2>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            Cron checks weekly logged hours against target (excluding org holidays and approved leave).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={running}
            onClick={onRunNow}
            className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? 'Running...' : 'Run Now'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onSave}
            className="chrono-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs cursor-pointer disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Rule'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
        <label className="flex items-center gap-2 text-xs cursor-pointer pt-2">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(event) => onChange({ ...config, enabled: event.target.checked })}
          />
          <span className="font-medium" style={{ color: 'var(--ink)' }}>
            Enable automatic alerts
          </span>
        </label>

        <label className="space-y-1 text-xs">
          <span style={{ color: 'var(--ink-muted)' }}>Minimum Shortfall (minutes)</span>
          <input
            type="number"
            min={15}
            max={2400}
            step={15}
            value={config.minShortfallMinutes}
            onChange={(event) =>
              onChange({
                ...config,
                minShortfallMinutes: Number(event.target.value) || 60,
              })
            }
            className="w-full rounded-lg border px-3 py-1.5 text-xs font-mono-tabular"
            style={FIELD_STYLE}
          />
        </label>

        <div className="space-y-1.5 text-xs">
          <span style={{ color: 'var(--ink-muted)' }}>Recipients</span>
          <div className="flex flex-wrap gap-3">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.notifyEmployee}
                onChange={(event) =>
                  onChange({ ...config, notifyEmployee: event.target.checked })
                }
              />
              <span style={{ color: 'var(--ink)' }}>Employee</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.notifyAdmin}
                onChange={(event) =>
                  onChange({ ...config, notifyAdmin: event.target.checked })
                }
              />
              <span style={{ color: 'var(--ink)' }}>Admins</span>
            </label>
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
          Run on days (UTC cron at 17:00)
        </p>
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAYS.map((day) => {
            const active = config.scheduleDays.includes(day.value)
            return (
              <button
                key={day.value}
                type="button"
                onClick={() => toggleDay(day.value)}
                className="rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer"
                style={{
                  borderColor: active ? 'var(--accent)' : 'var(--border)',
                  background: active ? 'var(--accent-soft)' : 'var(--surface-elevated)',
                  color: active ? 'var(--accent)' : 'var(--ink-muted)',
                }}
              >
                {day.label}
              </button>
            )
          })}
        </div>
        {config.lastRunAt && (
          <p className="font-mono-tabular text-[11px] pt-1" style={{ color: 'var(--ink-muted)' }}>
            Last executed: {new Date(config.lastRunAt).toLocaleString()}
          </p>
        )}
      </div>
    </section>
  )
}
