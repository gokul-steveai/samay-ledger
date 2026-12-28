'use client'

import { Flame } from 'lucide-react'
import { MetricCard } from '@/components/ui/MetricCard'
import { ProgressBar } from '@/components/ui/ProgressBar'
import type { UserAnalytics } from '@/core/utils/analytics'
import type { TimeSession } from '@/core/schemas/domain'
import { formatDuration } from '@/core/utils/date'

export function UserTelemetryPanel({
  analytics,
  sessions,
}: {
  analytics: UserAnalytics
  sessions: TimeSession[]
}) {
  const maxBarMinutes = Math.max(
    ...analytics.last14Days.map((d) => Math.max(d.loggedMinutes, d.targetMinutes)),
    60,
  )

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <MetricCard
          label="Logged (30d)"
          value={formatDuration(analytics.totalLogged30d)}
          sub={`of ${formatDuration(analytics.totalTarget30d)}`}
        />
        <MetricCard
          label="Billable Ratio"
          value={`${Math.round(analytics.billableRatioPct)}%`}
          sub={formatDuration(analytics.billableMinutes30d)}
          color="var(--covered)"
        />
        <MetricCard
          label="Target Hit Rate"
          value={`${Math.round(analytics.targetHitRatePct)}%`}
          sub={`${analytics.activeDays30d} active days`}
          color="var(--accent)"
        />
        <MetricCard
          label="Active Streak"
          value={`${analytics.currentStreakDays}d`}
          sub="consecutive rhythm"
          color="var(--warning)"
        />
        <MetricCard
          label="Avg Session"
          value={formatDuration(analytics.avgSessionMinutes)}
          sub={`${analytics.sessionCount30d} sessions`}
        />
      </div>

      <div className="chrono-card">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              14-Day Logged Velocity
            </h2>
            <p className="text-[11px] font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
              Daily hours vs target ceiling
            </p>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs" style={{ background: 'var(--accent)' }} /> Logged
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs" style={{ background: 'var(--covered)' }} /> Covered
            </span>
          </div>
        </div>

        <div className="flex items-end gap-2 h-44 pt-4">
          {analytics.last14Days.map((d) => {
            const heightPct = Math.max(2, (d.loggedMinutes / maxBarMinutes) * 100)
            const targetPct = Math.min(100, (d.targetMinutes / maxBarMinutes) * 100)
            const barColor =
              d.status === 'covered'
                ? 'var(--covered)'
                : d.loggedMinutes > 0
                  ? 'var(--accent)'
                  : 'var(--border)'
            return (
              <div
                key={d.dateKey}
                className="relative flex-1 flex flex-col items-center justify-end h-full"
                title={`${d.label}: ${formatDuration(d.loggedMinutes)} / ${formatDuration(d.targetMinutes)}`}
              >
                {d.targetMinutes > 0 && (
                  <div
                    className="absolute inset-x-0 h-px opacity-45"
                    style={{ bottom: `${targetPct}%`, background: 'var(--ink-muted)' }}
                  />
                )}
                <div
                  className="w-full max-w-[32px] rounded-t-md transition-all duration-300"
                  style={{
                    height: `${d.loggedMinutes > 0 ? heightPct : 3}%`,
                    background: barColor,
                    opacity: d.loggedMinutes > 0 ? 0.9 : 0.35,
                  }}
                />
                <span className="mt-2 font-mono-tabular text-[9px] truncate max-w-full" style={{ color: 'var(--ink-muted)' }}>
                  {d.dateKey.slice(8)}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="chrono-card">
          <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--ink)' }}>
            Category Allocation (30d)
          </h2>
          {analytics.categoryBreakdown.length === 0 ? (
            <p className="text-xs py-6 text-center" style={{ color: 'var(--ink-muted)' }}>
              Log sessions to populate category telemetry.
            </p>
          ) : (
            <div className="space-y-3">
              {analytics.categoryBreakdown.map((c) => (
                <div key={c.category}>
                  <div className="flex justify-between text-xs mb-1">
                    <span style={{ color: 'var(--ink)' }}>{c.category}</span>
                    <span className="font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
                      {formatDuration(c.minutes)} ({Math.round(c.pct)}%)
                    </span>
                  </div>
                  <ProgressBar pct={c.pct} color="var(--accent)" />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="chrono-card">
          <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--ink)' }}>
            Capture Source Mix
          </h2>
          {analytics.sourceBreakdown.length === 0 ? (
            <p className="text-xs py-6 text-center" style={{ color: 'var(--ink-muted)' }}>
              No sessions recorded in the last 30 days.
            </p>
          ) : (
            <div className="space-y-3">
              {analytics.sourceBreakdown.map((s) => (
                <div key={s.source}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="capitalize font-mono-tabular" style={{ color: 'var(--ink)' }}>
                      {s.source}
                    </span>
                    <span className="font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
                      {s.count} ({Math.round(s.pct)}%)
                    </span>
                  </div>
                  <ProgressBar pct={s.pct} color="var(--covered)" />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="chrono-card">
        <h2 className="text-sm font-semibold mb-3 flex items-center gap-2" style={{ color: 'var(--ink)' }}>
          <Flame className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          Recent Sessions
        </h2>
        {sessions.length === 0 ? (
          <p className="text-xs py-4 font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
            No activity yet. Press C to start tracking.
          </p>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {sessions.slice(0, 8).map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-4 py-2.5 text-xs">
                <div className="min-w-0">
                  <span className="font-medium truncate block" style={{ color: 'var(--ink)' }}>
                    {s.title}
                  </span>
                  <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    {s.dateKey} · {s.category} · {s.source}
                  </span>
                </div>
                <span className="font-mono-tabular font-semibold shrink-0" style={{ color: 'var(--ink)' }}>
                  {s.endAt === null ? 'LIVE' : formatDuration(s.durationMinutes)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
