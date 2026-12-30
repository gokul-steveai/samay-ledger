'use client'

import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, CornerDownLeft, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { DashboardWidgetsGrid } from '@/components/ledger/DashboardWidgetsGrid'
import { DayDetailPanel } from '@/components/ledger/DayDetailPanel'
import { DayTimelineRibbon } from '@/components/ledger/DayTimelineRibbon'
import { SCHEDULE_PRESETS } from '@/core/config/defaults'
import {
  computeWeekSummary,
  formatDuration,
  formatStopwatch,
  formatWeekRange,
  getTodayKey,
} from '@/core/utils/date'
import { getDayMood } from '@/core/utils/dayMood'
import { quickLogFromText } from '@/lib/quickLog'
import { useChronoStore } from '@/stores/useChronoStore'

export default function WeeklyDashboardPage() {
  const hydrated = useChronoStore((s) => s.hydrated)
  const sessions = useChronoStore((s) => s.sessions)
  const leaves = useChronoStore((s) => s.leaves)
  const holidays = useChronoStore((s) => s.holidays)
  const settings = useChronoStore((s) => s.settings)
  const activeWeekStartKey = useChronoStore((s) => s.activeWeekStartKey)
  const selectedDateKey = useChronoStore((s) => s.selectedDateKey)
  const shiftWeek = useChronoStore((s) => s.shiftWeek)
  const jumpToToday = useChronoStore((s) => s.jumpToToday)
  const selectDate = useChronoStore((s) => s.selectDate)
  const updateSettings = useChronoStore((s) => s.updateSettings)

  const [nowMs, setNowMs] = useState(() => Date.now())
  const [quickText, setQuickText] = useState('')
  const [parsing, setParsing] = useState(false)

  const liveSession = sessions.find((s) => s.endAt === null) ?? null

  useEffect(() => {
    const id = window.setInterval(
      () => setNowMs(Date.now()),
      liveSession ? 1000 : 30000,
    )
    return () => window.clearInterval(id)
  }, [liveSession])

  const todayKey = hydrated ? getTodayKey() : activeWeekStartKey
  const holidayDates = new Set(holidays.map((holiday) => holiday.holidayDate))
  const summary = computeWeekSummary(
    activeWeekStartKey,
    sessions,
    leaves,
    settings,
    todayKey,
    nowMs,
    holidayDates,
  )
  const selectedDay =
    summary.days.find((d) => d.dateKey === selectedDateKey) ?? null

  const handleQuickLog = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!quickText.trim()) return
    setParsing(true)
    try {
      const ok = await quickLogFromText(quickText)
      if (ok) setQuickText('')
    } finally {
      setParsing(false)
    }
  }

  const isCovered = summary.deltaMinutes >= 0

  return (
    <div className="space-y-8">
      {hydrated && !settings.onboarded && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b pb-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <p className="font-mono-tabular text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span style={{ color: 'var(--accent)' }}>init</span> choose weekly target preset:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {SCHEDULE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={async () => {
                  await updateSettings({ weekdayTargets: preset.targets, onboarded: true })
                  toast.success(`preset → ${preset.name}`)
                }}
                className="chrono-btn-ghost px-2.5 py-1 text-xs font-mono-tabular cursor-pointer"
              >
                {preset.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Hero Chronometer + Telemetry */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <button
              type="button"
              onClick={() => shiftWeek(-1)}
              className="p-1 rounded-md border opacity-70 hover:opacity-100 cursor-pointer"
              style={{ borderColor: 'var(--border)' }}
              aria-label="Previous week"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono-tabular text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
              {formatWeekRange(activeWeekStartKey)}
            </span>
            <button
              type="button"
              onClick={() => shiftWeek(1)}
              className="p-1 rounded-md border opacity-70 hover:opacity-100 cursor-pointer"
              style={{ borderColor: 'var(--border)' }}
              aria-label="Next week"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={jumpToToday}
              className="font-mono-tabular text-[11px] px-2 py-0.5 rounded-md cursor-pointer"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              today
            </button>
          </div>

          <div className="flex items-baseline gap-3 flex-wrap">
            <h1 className="font-mono-tabular text-5xl sm:text-6xl font-semibold tracking-tight leading-none">
              {liveSession
                ? formatStopwatch(nowMs - liveSession.startAt)
                : formatDuration(summary.totalLoggedMinutes)}
            </h1>
            <span className="font-mono-tabular text-base sm:text-lg" style={{ color: 'var(--ink-muted)' }}>
              {liveSession ? 'running' : `/ ${formatDuration(summary.totalEffectiveTargetMinutes)}`}
            </span>
          </div>
          <p className="mt-2.5 font-mono-tabular text-xs" style={{ color: 'var(--ink-muted)' }}>
            {isCovered ? (
              <span style={{ color: 'var(--covered)' }}>
                +{formatDuration(summary.deltaMinutes)} ahead of target
              </span>
            ) : (
              <>
                <span style={{ color: 'var(--warning)' }}>{formatDuration(summary.deltaMinutes)}</span>{' '}
                remaining
                {summary.remainingWorkDays > 0
                  ? ` · pace ~${formatDuration(summary.recommendedDailyMinutes)}/d`
                  : ''}
              </>
            )}
          </p>
        </div>

        <div
          className="grid grid-cols-3 gap-6 border-t lg:border-t-0 lg:border-l pt-4 lg:pt-0 lg:pl-8"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <p className="text-[10px] font-mono-tabular uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>coverage</p>
            <p className="font-mono-tabular text-2xl font-semibold mt-0.5">{Math.round(summary.progressPct)}%</p>
          </div>
          <div>
            <p className="text-[10px] font-mono-tabular uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>days left</p>
            <p className="font-mono-tabular text-2xl font-semibold mt-0.5">{summary.remainingWorkDays}</p>
          </div>
          <div>
            <p className="text-[10px] font-mono-tabular uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>top focus</p>
            <p className="text-base font-semibold mt-1.5 truncate max-w-[110px]">
              {summary.categoryTotals[0]?.category ?? '-'}
            </p>
          </div>
        </div>
      </section>

      {/* Warp-style NL Command Prompt */}
      <form
        onSubmit={handleQuickLog}
        className="flex items-center gap-3 rounded-xl border px-4 py-3 transition-colors"
        style={{
          background: 'var(--surface)',
          borderColor: quickText ? 'var(--accent)' : 'var(--border-strong)',
        }}
      >
        <Sparkles className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
        <input
          type="text"
          value={quickText}
          onChange={(e) => setQuickText(e.target.value)}
          placeholder='log 2h 15m api refactor yesterday #billable'
          className="flex-1 bg-transparent font-mono-tabular text-xs sm:text-sm outline-none placeholder:opacity-45"
        />
        <button
          type="submit"
          disabled={parsing || !quickText.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-mono-tabular cursor-pointer disabled:opacity-35"
          style={{
            borderColor: 'var(--border-strong)',
            background: 'var(--surface-elevated)',
            color: 'var(--ink)',
          }}
        >
          <CornerDownLeft className="h-3 w-3" />
          <span>{parsing ? 'parsing' : 'enter'}</span>
        </button>
      </form>

      <DayTimelineRibbon
        sessions={sessions}
        todayKey={todayKey}
        nowMs={nowMs}
        hydrated={hydrated}
      />

      {/* Frameless Hairline 7-Day Matrix */}
      <section>
        <div
          className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar lg:grid lg:grid-cols-7 border-y divide-x"
          style={{ borderColor: 'var(--border)' }}
        >
          {summary.days.map((day) => {
            const isSelected = selectedDateKey === day.dateKey
            const isToday = day.dateKey === todayKey
            const mood = getDayMood(day)
            return (
              <button
                key={day.dateKey}
                type="button"
                onClick={() => selectDate(isSelected ? null : day.dateKey)}
                className="relative snap-start shrink-0 min-w-[132px] lg:min-w-0 px-4 py-4 text-left transition-colors cursor-pointer"
                style={{
                  borderColor: 'var(--border)',
                  background: isSelected ? 'var(--surface-elevated)' : mood.bg,
                }}
              >
                <div className="flex items-center justify-between mb-3">
                  <span
                    className="font-mono-tabular text-[10px] uppercase tracking-wider"
                    style={{ color: isToday ? 'var(--accent)' : mood.text }}
                  >
                    {day.weekdayLabel} {day.dayNumber}
                  </span>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: mood.dot }} />
                </div>
                <p className="font-mono-tabular text-xl font-semibold" style={{ color: 'var(--ink)' }}>
                  {day.isLeaveDay ? 'OFF' : formatDuration(day.loggedMinutes)}
                </p>
                <p className="font-mono-tabular text-[10px] mt-1" style={{ color: 'var(--ink-muted)' }}>
                  {day.isLeaveDay
                    ? 'leave credited'
                    : day.effectiveTargetMinutes > 0
                      ? `of ${formatDuration(day.effectiveTargetMinutes)}`
                      : 'rest'}
                </p>
                <div className="absolute inset-x-0 bottom-0 h-0.5" style={{ background: 'var(--border)' }}>
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${Math.round(day.progressPct)}%`,
                      background: mood.dot,
                    }}
                  />
                </div>
              </button>
            )
          })}
        </div>

        {selectedDay && (
          <DayDetailPanel
            dateKey={selectedDay.dateKey}
            effectiveTargetMinutes={selectedDay.effectiveTargetMinutes}
            loggedMinutes={selectedDay.loggedMinutes}
            leaveMinutes={selectedDay.leaveMinutes}
            nowMs={nowMs}
            onClose={() => selectDate(null)}
          />
        )}
      </section>

      <DashboardWidgetsGrid
        widgets={settings.widgets}
        summary={summary}
        leaves={leaves}
        todayKey={todayKey}
      />
    </div>
  )
}
