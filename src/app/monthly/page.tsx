'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { RegularizationPanel } from '@/components/attendance/RegularizationPanel'
import { DayDetailPanel } from '@/components/ledger/DayDetailPanel'
import { MetricCard } from '@/components/ui/MetricCard'
import {
  computeDaySummary,
  formatDuration,
  getMonthDateKeys,
  getTodayKey,
  getWeekdayIndex,
  MONTH_SHORT,
} from '@/core/utils/date'
import { DAY_MOOD_LEGEND, getDayMood } from '@/core/utils/dayMood'
import { useChronoStore } from '@/stores/useChronoStore'

const MON_FIRST_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

export default function MonthlyPage() {
  const hydrated = useChronoStore((s) => s.hydrated)
  const sessions = useChronoStore((s) => s.sessions)
  const leaves = useChronoStore((s) => s.leaves)
  const holidays = useChronoStore((s) => s.holidays)
  const settings = useChronoStore((s) => s.settings)

  const [year, setYear] = useState(() => new Date().getFullYear())
  const [month, setMonth] = useState(() => new Date().getMonth())
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [nowMs] = useState(() => Date.now())

  const todayKey = hydrated ? getTodayKey() : `${year}-${String(month + 1).padStart(2, '0')}-01`
  const keys = getMonthDateKeys(year, month)
  const firstKey = keys[0]
  // Shift JS weekday (0=Sun..6=Sat) to Monday-first offset (0=Mon..6=Sun)
  const leadingBlanks = firstKey ? (getWeekdayIndex(firstKey) + 6) % 7 : 0

  const holidayDates = new Set(holidays.map((holiday) => holiday.holidayDate))
  const summaries = keys.map((k) =>
    computeDaySummary(k, sessions, leaves, settings, todayKey, nowMs, holidayDates),
  )
  const selectedDay = summaries.find((d) => d.dateKey === selectedKey) ?? null
  const totalLogged = summaries.reduce((s, d) => s + d.loggedMinutes, 0)
  const totalTarget = summaries.reduce((s, d) => s + d.effectiveTargetMinutes, 0)
  const coveredDays = summaries.filter((d) => d.status === 'covered').length

  const shiftMonth = (delta: number) => {
    const dt = new Date(year, month + delta, 1)
    setYear(dt.getFullYear())
    setMonth(dt.getMonth())
    setSelectedKey(null)
  }

  return (
    <div className="space-y-4">
      <div className="chrono-card flex items-center justify-between py-3">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          className="chrono-btn-ghost p-2 cursor-pointer"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <h1 className="text-lg font-semibold" style={{ color: 'var(--ink)' }}>
          {MONTH_SHORT[month]} {year}
        </h1>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          className="chrono-btn-ghost p-2 cursor-pointer"
          aria-label="Next month"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard label="Logged" value={formatDuration(totalLogged)} />
        <MetricCard label="Target" value={formatDuration(totalTarget)} />
        <MetricCard label="Covered Days" value={String(coveredDays)} color="var(--covered)" />
      </div>

      <div className="chrono-card">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Monthly Calendar
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {DAY_MOOD_LEGEND.map((m) => (
              <span key={m.key} className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: m.dot }} />
                {m.label}
              </span>
            ))}
          </div>
        </div>

        {/* Fixed Mon–Sun Header */}
        <div className="grid grid-cols-7 gap-2 mb-2">
          {MON_FIRST_HEADERS.map((label) => (
            <div
              key={label}
              className="px-2 py-1 text-[10px] font-mono-tabular uppercase tracking-wider text-center sm:text-left"
              style={{ color: 'var(--ink-muted)' }}
            >
              {label}
            </div>
          ))}
        </div>

        {/* Mon–Sun Aligned Day Cells */}
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: leadingBlanks }).map((_, idx) => (
            <div key={`blank-${idx}`} className="hidden sm:block rounded-xl" />
          ))}

          {summaries.map((d) => {
            const isSelected = selectedKey === d.dateKey
            const isToday = d.dateKey === todayKey
            const mood = getDayMood(d)
            return (
              <button
                key={d.dateKey}
                type="button"
                onClick={() => setSelectedKey(isSelected ? null : d.dateKey)}
                className="rounded-xl border p-2.5 text-left transition-colors cursor-pointer hover:opacity-95"
                style={{
                  borderColor: isSelected
                    ? 'var(--accent)'
                    : isToday
                      ? mood.dot
                      : mood.border,
                  background: mood.bg,
                  boxShadow: isSelected ? '0 0 0 1px var(--accent)' : 'none',
                }}
              >
                <div className="flex justify-between items-center text-[11px] mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: mood.dot }} />
                    <span className="font-mono-tabular font-semibold" style={{ color: 'var(--ink)' }}>
                      {d.dayNumber}
                    </span>
                  </span>
                  <span className="hidden sm:inline text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    {d.weekdayLabel}
                  </span>
                </div>
                <p
                  className="font-mono-tabular text-[11px] sm:text-xs font-medium truncate"
                  style={{ color: mood.key === 'upcoming' || mood.key === 'rest' ? 'var(--ink-muted)' : mood.text }}
                >
                  {d.isLeaveDay ? 'Leave' : formatDuration(d.loggedMinutes)}
                </p>
              </button>
            )
          })}
        </div>

        {selectedDay ? (
          <DayDetailPanel
            dateKey={selectedDay.dateKey}
            effectiveTargetMinutes={selectedDay.effectiveTargetMinutes}
            loggedMinutes={selectedDay.loggedMinutes}
            leaveMinutes={selectedDay.leaveMinutes}
            nowMs={nowMs}
            onClose={() => setSelectedKey(null)}
          />
        ) : (
          <p className="mt-4 text-center text-xs font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
            Select any date to view, add, or edit time and leave.
          </p>
        )}
      </div>

      <RegularizationPanel />
    </div>
  )
}
