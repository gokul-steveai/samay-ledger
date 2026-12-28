'use client'

import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { DayDetailPanel } from '@/components/ledger/DayDetailPanel'
import type { LeaveEntry } from '@/core/schemas/domain'
import { formatDuration } from '@/core/utils/date'
import type { ReportData } from '@/core/utils/reports'

export function ReportReviewPanel({
  reportData,
  leaves,
  editDateKey,
  nowMs,
  onSelectDate,
  onDeleteLeave,
}: {
  reportData: ReportData
  leaves: LeaveEntry[]
  editDateKey: string | null
  nowMs: number
  onSelectDate: (dateKey: string | null) => void
  onDeleteLeave: (id: string) => Promise<void>
}) {
  const periodStart = reportData.days[0]?.dateKey
  const periodEnd = reportData.days[reportData.days.length - 1]?.dateKey
  const periodLeaves = leaves.filter(
    (l) => periodStart && periodEnd && l.endDateKey >= periodStart && l.startDateKey <= periodEnd,
  )
  const selectedDay = reportData.days.find((d) => d.dateKey === editDateKey) ?? null

  return (
    <div className="chrono-card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Review &amp; Edit Before Sending
          </h2>
          <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            Click any date to view, edit time, or manage leave before sending.
          </p>
        </div>
        <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-muted)' }}>
          {reportData.periodLabel}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {reportData.editableDays.map((d) => {
          const active = editDateKey === d.dateKey
          return (
            <button
              key={d.dateKey}
              type="button"
              onClick={() => onSelectDate(active ? null : d.dateKey)}
              className="rounded-lg border px-2.5 py-2 text-left cursor-pointer transition-colors"
              style={{
                borderColor: active ? 'var(--accent)' : 'var(--border)',
                background: active ? 'var(--accent-soft)' : 'var(--canvas)',
              }}
            >
              <div className="flex justify-between text-[10px] font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
                <span>{d.weekdayLabel}</span>
                <span>{d.dayNumber}</span>
              </div>
              <p className="font-mono-tabular text-xs font-semibold mt-0.5" style={{ color: 'var(--ink)' }}>
                {d.isLeaveDay ? 'Leave' : formatDuration(d.loggedMinutes)}
              </p>
            </button>
          )
        })}
      </div>

      {periodLeaves.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
          <p className="text-[10px] font-mono-tabular uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
            Leaves in this period
          </p>
          {periodLeaves.map((l) => (
            <div
              key={l.id}
              className="flex items-center justify-between text-xs rounded-lg border px-3 py-1.5"
              style={{ borderColor: 'var(--border)', background: 'var(--canvas)' }}
            >
              <span style={{ color: 'var(--ink)' }}>
                <span className="capitalize font-medium">{l.type.replace('_', ' ')}</span> ·{' '}
                <span className="font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
                  {l.startDateKey}
                  {l.endDateKey !== l.startDateKey ? ` → ${l.endDateKey}` : ''} ({l.hoursCredited}h/d)
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  void onDeleteLeave(l.id)
                  toast.success('Leave removed')
                }}
                className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
                style={{ color: 'var(--ink-muted)' }}
                aria-label="Remove leave entry"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {selectedDay && (
        <DayDetailPanel
          dateKey={selectedDay.dateKey}
          effectiveTargetMinutes={selectedDay.effectiveTargetMinutes}
          loggedMinutes={selectedDay.loggedMinutes}
          leaveMinutes={selectedDay.leaveMinutes}
          nowMs={nowMs}
          onClose={() => onSelectDate(null)}
        />
      )}
    </div>
  )
}
