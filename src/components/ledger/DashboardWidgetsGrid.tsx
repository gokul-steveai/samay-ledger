'use client'

import { ProgressBar } from '@/components/ui/ProgressBar'
import type { LeaveEntry, WidgetLayoutItem } from '@/core/schemas/domain'
import { formatDuration, type WeekSummary } from '@/core/utils/date'

const EXTRA_WIDGET_IDS = new Set([
  'balance-dial',
  'pace-copilot',
  'focus-mix',
  'leave-snapshot',
])

export function DashboardWidgetsGrid({
  widgets,
  summary,
  leaves,
  todayKey,
}: {
  widgets: WidgetLayoutItem[]
  summary: WeekSummary
  leaves: LeaveEntry[]
  todayKey: string
}) {
  const enabledExtras = [...widgets]
    .filter((w) => w.enabled && EXTRA_WIDGET_IDS.has(w.widgetId))
    .sort((a, b) => a.order - b.order)

  if (enabledExtras.length === 0) return null

  const upcomingLeaves = leaves
    .filter((l) => l.endDateKey >= todayKey)
    .sort((a, b) => a.startDateKey.localeCompare(b.startDateKey))
    .slice(0, 3)

  return (
    <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
      {enabledExtras.map((w) => {
        if (w.widgetId === 'balance-dial') {
          return (
            <div key={w.widgetId} className="chrono-card">
              <p className="text-[10px] font-mono-tabular uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
                Coverage Dial
              </p>
              <p className="font-mono-tabular text-2xl font-semibold mt-1 mb-2" style={{ color: 'var(--ink)' }}>
                {Math.round(summary.progressPct)}%
              </p>
              <ProgressBar
                pct={summary.progressPct}
                color={summary.progressPct >= 100 ? 'var(--covered)' : 'var(--accent)'}
              />
            </div>
          )
        }
        if (w.widgetId === 'pace-copilot') {
          return (
            <div key={w.widgetId} className="chrono-card">
              <p className="text-[10px] font-mono-tabular uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
                Pace Copilot
              </p>
              <p className="text-sm font-semibold mt-1.5" style={{ color: 'var(--ink)' }}>
                {summary.deltaMinutes >= 0
                  ? 'Target achieved'
                  : `~${formatDuration(summary.recommendedDailyMinutes)}/day`}
              </p>
              <p className="text-[11px] mt-1 font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
                {summary.remainingWorkDays} workday{summary.remainingWorkDays === 1 ? '' : 's'} left
              </p>
            </div>
          )
        }
        if (w.widgetId === 'focus-mix') {
          return (
            <div key={w.widgetId} className="chrono-card">
              <p className="text-[10px] font-mono-tabular uppercase tracking-wider mb-2" style={{ color: 'var(--ink-muted)' }}>
                Focus Mix
              </p>
              {summary.categoryTotals.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>No sessions yet</p>
              ) : (
                <div className="space-y-1.5">
                  {summary.categoryTotals.slice(0, 2).map((cat) => (
                    <div key={cat.category} className="flex justify-between text-xs">
                      <span style={{ color: 'var(--ink)' }}>{cat.category}</span>
                      <span className="font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
                        {formatDuration(cat.minutes)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        }
        if (w.widgetId === 'leave-snapshot') {
          return (
            <div key={w.widgetId} className="chrono-card">
              <p className="text-[10px] font-mono-tabular uppercase tracking-wider mb-2" style={{ color: 'var(--ink-muted)' }}>
                Upcoming Leave
              </p>
              {upcomingLeaves.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>None scheduled</p>
              ) : (
                <div className="space-y-1">
                  {upcomingLeaves.map((l) => (
                    <div key={l.id} className="flex justify-between text-xs">
                      <span className="capitalize" style={{ color: 'var(--ink)' }}>
                        {l.type.replace('_', ' ')}
                      </span>
                      <span className="font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
                        {l.startDateKey}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        }
        return null
      })}
    </section>
  )
}
