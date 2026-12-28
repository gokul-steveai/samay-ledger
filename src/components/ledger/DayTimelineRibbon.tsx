'use client'

import { useMemo } from 'react'
import type { DateKey, TimeSession } from '@/core/schemas/domain'

const HOUR_TICKS = [0, 6, 12, 18, 24]

export function DayTimelineRibbon({
  sessions,
  todayKey,
  nowMs,
  hydrated,
}: {
  sessions: TimeSession[]
  todayKey: DateKey
  nowMs: number
  hydrated: boolean
}) {
  const blocks = useMemo(() => {
    return sessions
      .filter((s) => s.dateKey === todayKey)
      .map((s) => {
        const start = new Date(s.startAt)
        const end = new Date(s.endAt ?? nowMs)
        const startPct = ((start.getHours() * 60 + start.getMinutes()) / 1440) * 100
        const rawEndPct = ((end.getHours() * 60 + end.getMinutes()) / 1440) * 100
        const endPct = rawEndPct < startPct ? 100 : Math.max(startPct + 1.2, rawEndPct)
        return {
          id: s.id,
          left: Math.max(0, Math.min(98, startPct)),
          width: Math.max(1.2, Math.min(100 - startPct, endPct - startPct)),
          live: s.endAt === null,
          title: s.title,
        }
      })
  }, [sessions, todayKey, nowMs])

  const nowPct = useMemo(() => {
    const d = new Date(nowMs)
    return ((d.getHours() * 60 + d.getMinutes()) / 1440) * 100
  }, [nowMs])

  return (
    <section>
      <div
        className="flex items-center justify-between mb-2 font-mono-tabular text-[10px] uppercase tracking-wider"
        style={{ color: 'var(--ink-muted)' }}
      >
        <span>today timeline · {todayKey}</span>
        <span>
          {blocks.length} block{blocks.length === 1 ? '' : 's'}
        </span>
      </div>
      <div
        className="relative h-8 w-full overflow-hidden rounded-lg border"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        {[25, 50, 75].map((pct) => (
          <div
            key={pct}
            className="absolute inset-y-0 w-px"
            style={{ left: `${pct}%`, background: 'var(--border)' }}
          />
        ))}
        {blocks.map((b) => (
          <div
            key={b.id}
            title={b.title}
            className={`absolute top-1.5 bottom-1.5 rounded-sm ${b.live ? 'animate-pulse' : ''}`}
            style={{
              left: `${b.left}%`,
              width: `${b.width}%`,
              background: 'var(--accent)',
              opacity: b.live ? 0.95 : 0.72,
            }}
          />
        ))}
        {hydrated && (
          <div
            className="absolute inset-y-0 w-0.5"
            style={{ left: `${nowPct}%`, background: 'var(--ink)' }}
          />
        )}
      </div>
      <div
        className="mt-1 flex justify-between font-mono-tabular text-[10px]"
        style={{ color: 'var(--ink-muted)' }}
      >
        {HOUR_TICKS.map((h) => (
          <span key={h}>{String(h).padStart(2, '0')}:00</span>
        ))}
      </div>
    </section>
  )
}
