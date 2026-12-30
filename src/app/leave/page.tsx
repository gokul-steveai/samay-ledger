'use client'

import { useState } from 'react'
import { Palmtree, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { LeaveBalancePanel } from '@/components/leave/LeaveBalancePanel'
import type { LeaveType } from '@/core/schemas/domain'
import { getTargetMinutesForDay, getTodayKey } from '@/core/utils/date'
import { useChronoStore } from '@/stores/useChronoStore'
import { useAuthStore } from '@/stores/useAuthStore'

export default function LeavePage() {
  const leaves = useChronoStore((s) => s.leaves)
  const holidays = useChronoStore((s) => s.holidays)
  const settings = useChronoStore((s) => s.settings)
  const addLeave = useChronoStore((s) => s.addLeave)
  const deleteLeave = useChronoStore((s) => s.deleteLeave)
  const canWrite = useAuthStore((s) => s.can('leave:write'))

  const today = getTodayKey()
  const [startDateKey, setStartDateKey] = useState(today)
  const [endDateKey, setEndDateKey] = useState(today)
  const [type, setType] = useState<LeaveType>('pto')
  const [hoursCredited, setHoursCredited] = useState('8')
  const [note, setNote] = useState('')

  const scheduledHours = Math.max(0, getTargetMinutesForDay(startDateKey, settings) / 60)
  const halfDayHours = Math.round(((scheduledHours > 0 ? scheduledHours : 8) / 2) * 100) / 100
  const effectiveHoursCredited =
    type === 'half_day' ? halfDayHours : Math.max(0, Number(hoursCredited) || 8)

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (endDateKey < startDateKey) {
      toast.error('End date must be on or after start date')
      return
    }
    try {
      await addLeave({
        startDateKey,
        endDateKey,
        type,
        hoursCredited: effectiveHoursCredited,
        note,
      })
      setNote('')
      toast.success('Leave saved and balance updated.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to apply leave.')
    }
  }

  return (
    <div className="space-y-4">
      <LeaveBalancePanel />

      <div className="chrono-card">
        <div className="flex items-center gap-2 mb-4">
          <Palmtree className="h-5 w-5" style={{ color: 'var(--covered)' }} />
          <div>
            <h1 className="text-lg font-semibold">Leave &amp; Days Off</h1>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              Automatically credits hours against daily and weekly targets.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <input
            type="date"
            value={startDateKey}
            onChange={(e) => setStartDateKey(e.target.value)}
            className="sm:col-span-3 rounded-xl border bg-transparent px-3 py-2 text-xs outline-none"
            style={{ borderColor: 'var(--border)' }}
          />
          <input
            type="date"
            value={endDateKey}
            onChange={(e) => setEndDateKey(e.target.value)}
            className="sm:col-span-3 rounded-xl border bg-transparent px-3 py-2 text-xs outline-none"
            style={{ borderColor: 'var(--border)' }}
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value as LeaveType)}
            className="sm:col-span-2 rounded-xl border px-3 py-2 text-xs outline-none"
            style={{ borderColor: 'var(--border)', background: 'var(--surface-elevated)' }}
          >
            <option value="pto">PTO</option>
            <option value="sick">Sick</option>
            <option value="half_day">Half day</option>
          </select>
          <input
            type="number"
            min={0}
            max={24}
            step={0.5}
            disabled={type === 'half_day'}
            value={type === 'half_day' ? String(halfDayHours) : hoursCredited}
            onChange={(e) => setHoursCredited(e.target.value)}
            placeholder="Hrs/day"
            title={type === 'half_day' ? 'Half-day hours are calculated automatically from your organization schedule' : undefined}
            className="sm:col-span-2 rounded-xl border bg-transparent px-3 py-2 font-mono-tabular text-xs outline-none disabled:opacity-60"
            style={{ borderColor: 'var(--border)' }}
          />
          <button
            type="submit"
            disabled={!canWrite}
            className="sm:col-span-2 chrono-btn-primary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs cursor-pointer disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" /> Add leave
          </button>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note..."
            className="sm:col-span-12 rounded-xl border bg-transparent px-3 py-2 text-xs outline-none"
            style={{ borderColor: 'var(--border)' }}
          />
        </form>
      </div>

      <div className="chrono-card">
        <h2 className="text-sm font-semibold mb-1">Organization Public Holidays</h2>
        <p className="text-xs mb-3" style={{ color: 'var(--ink-muted)' }}>
          Org-wide days off. Only an Admin can add or remove these from the Admin panel.
        </p>
        {holidays.length === 0 ? (
          <p className="py-4 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
            No organization holidays configured.
          </p>
        ) : (
          <div className="space-y-2">
            {holidays.map((holiday) => (
              <div
                key={holiday.id}
                className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs"
                style={{ borderColor: 'var(--border)', background: 'var(--canvas)' }}
              >
                <span className="font-medium" style={{ color: 'var(--ink)' }}>
                  {holiday.name}
                </span>
                <span className="font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
                  {holiday.holidayDate}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="chrono-card">
        <h2 className="text-sm font-semibold mb-3">Scheduled Entries</h2>
        {leaves.length === 0 ? (
          <p className="py-6 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
            No leave entries yet.
          </p>
        ) : (
          <div className="space-y-2">
            {leaves.map((entry) => {
              const canRemove = canWrite && entry.type !== 'holiday'
              return (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5"
                  style={{ borderColor: 'var(--border)', background: 'var(--canvas)' }}
                >
                  <div>
                    <p className="text-xs sm:text-sm font-medium capitalize">
                      {entry.type.replace('_', ' ')} ·{' '}
                      <span className="font-mono-tabular">{entry.startDateKey}</span>
                      {entry.endDateKey !== entry.startDateKey && (
                        <span className="font-mono-tabular"> → {entry.endDateKey}</span>
                      )}
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {entry.hoursCredited}h/day credited {entry.note ? `· ${entry.note}` : ''}
                    </p>
                  </div>
                  {canRemove ? (
                    <button
                      type="button"
                      onClick={() => void deleteLeave(entry.id)}
                      className="p-1.5 opacity-60 hover:opacity-100 cursor-pointer"
                      aria-label="Delete leave"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : entry.type === 'holiday' ? (
                    <span
                      className="font-mono-tabular text-[10px] uppercase"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      Manage in Admin
                    </span>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
