'use client'

import { useState } from 'react'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatDuration } from '@/core/utils/date'

export interface DailyTrendPoint {
  date: string
  totalMinutes: number
  billableMinutes: number
  sessionCount: number
}

export interface CategorySlice {
  category: string
  totalMinutes: number
  sessionCount: number
  pct: number
}

export interface EmployeeBarItem {
  userId: string
  name: string
  totalMinutes: number
  billableMinutes: number
}

export interface LeaveTypeSlice {
  type: string
  entryCount: number
  totalHours: number
}

const SLICE_COLORS = [
  'var(--accent)',
  'var(--covered)',
  'var(--warning)',
  'var(--danger)',
  'var(--ink-muted)',
]

const LEAVE_TYPE_LABELS: Record<string, string> = {
  pto: 'Paid Time Off',
  sick: 'Sick Leave',
  half_day: 'Half Day',
  holiday: 'Holiday',
}

export function DailyVelocityChart({ data }: { data: DailyTrendPoint[] }) {
  const [hovered, setHovered] = useState<DailyTrendPoint | null>(null)

  if (data.length === 0) {
    return <EmptyState message="No logged sessions in this date range." />
  }

  const maxMinutes = Math.max(60, ...data.map((d) => d.totalMinutes))
  const height = 160
  const padBottom = 22
  const chartH = height - padBottom
  const barGap = 4
  const slotW = Math.max(10, Math.min(36, 620 / data.length))
  const width = Math.max(320, data.length * slotW)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs font-mono-tabular min-h-[18px]">
        <div className="flex items-center gap-3" style={{ color: 'var(--ink-muted)' }}>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm" style={{ background: 'var(--accent)' }} />
            Total
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm" style={{ background: 'var(--covered)' }} />
            Billable
          </span>
        </div>
        {hovered ? (
          <span style={{ color: 'var(--ink)' }}>
            {hovered.date} · {formatDuration(hovered.totalMinutes)} total ·{' '}
            {formatDuration(hovered.billableMinutes)} billable
          </span>
        ) : (
          <span style={{ color: 'var(--ink-muted)' }}>Hover any bar for details</span>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-44"
          role="img"
          aria-label="Daily logged hours chart"
        >
          {[0.25, 0.5, 0.75, 1].map((t) => {
            const y = chartH - t * chartH
            return (
              <line
                key={t}
                x1={0}
                x2={width}
                y1={y}
                y2={y}
                stroke="var(--border)"
                strokeDasharray="3 4"
                strokeWidth={1}
              />
            )
          })}

          {data.map((pt, idx) => {
            const totalH = Math.max(2, (pt.totalMinutes / maxMinutes) * chartH)
            const billableH =
              pt.billableMinutes > 0
                ? Math.max(2, (pt.billableMinutes / maxMinutes) * chartH)
                : 0
            const x = idx * slotW + barGap / 2
            const barW = Math.max(4, slotW - barGap)
            const isHovered = hovered?.date === pt.date
            const labelStep = Math.max(1, Math.ceil(data.length / 8))

            return (
              <g
                key={pt.date}
                onMouseEnter={() => setHovered(pt)}
                onMouseLeave={() => setHovered(null)}
                className="cursor-pointer"
              >
                <rect
                  x={x}
                  y={chartH - totalH}
                  width={barW}
                  height={totalH}
                  rx={4}
                  fill="var(--accent)"
                  opacity={hovered && !isHovered ? 0.35 : 0.9}
                />
                {billableH > 0 && (
                  <rect
                    x={x}
                    y={chartH - billableH}
                    width={barW}
                    height={billableH}
                    rx={4}
                    fill="var(--covered)"
                    opacity={hovered && !isHovered ? 0.4 : 1}
                  />
                )}
                {(idx % labelStep === 0 || idx === data.length - 1) && (
                  <text
                    x={x + barW / 2}
                    y={height - 5}
                    textAnchor="middle"
                    fontSize={9}
                    fill="var(--ink-muted)"
                    className="font-mono-tabular"
                  >
                    {pt.date.slice(5)}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}

export function CategoryDonutChart({
  data,
  totalMinutes,
}: {
  data: CategorySlice[]
  totalMinutes: number
}) {
  const [active, setActive] = useState<string | null>(null)

  if (data.length === 0 || totalMinutes <= 0) {
    return <EmptyState message="No category breakdown yet." />
  }

  const size = 160
  const stroke = 20
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const slices = data.slice(0, 5)
  const segments = slices.reduce<
    Array<CategorySlice & { color: string; dash: number; offset: number }>
  >((acc, slice, idx) => {
    const prevUsed = acc.reduce((sum, item) => sum + item.dash, 0)
    const dash = (slice.totalMinutes / totalMinutes) * circumference
    acc.push({
      ...slice,
      color: SLICE_COLORS[idx % SLICE_COLORS.length] ?? 'var(--accent)',
      dash,
      offset: prevUsed,
    })
    return acc
  }, [])
  const focused = slices.find((s) => s.category === active) ?? null

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative shrink-0">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label="Category allocation donut chart"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--border)"
            strokeWidth={stroke}
          />
          {segments.map((seg) => {
            const isDimmed = active !== null && active !== seg.category
            return (
              <circle
                key={seg.category}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={active === seg.category ? stroke + 3 : stroke}
                strokeDasharray={`${Math.max(1, seg.dash - 2)} ${circumference}`}
                strokeDashoffset={-seg.offset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
                opacity={isDimmed ? 0.35 : 1}
                className="cursor-pointer transition-all"
                onMouseEnter={() => setActive(seg.category)}
                onMouseLeave={() => setActive(null)}
              />
            )
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span
            className="text-base font-semibold font-mono-tabular"
            style={{ color: 'var(--ink)' }}
          >
            {focused ? formatDuration(focused.totalMinutes) : formatDuration(totalMinutes)}
          </span>
          <span className="text-[10px] truncate max-w-[92px]" style={{ color: 'var(--ink-muted)' }}>
            {focused ? focused.category : 'total logged'}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {segments.map((seg) => {
          return (
            <button
              key={seg.category}
              type="button"
              onMouseEnter={() => setActive(seg.category)}
              onMouseLeave={() => setActive(null)}
              className="w-full flex items-center justify-between gap-3 rounded-lg px-2 py-1 text-xs cursor-pointer transition-colors"
              style={{
                background:
                  active === seg.category ? 'var(--surface-elevated)' : 'transparent',
              }}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: seg.color }} />
                <span className="truncate" style={{ color: 'var(--ink)' }}>
                  {seg.category}
                </span>
              </span>
              <span className="font-mono-tabular shrink-0" style={{ color: 'var(--ink-muted)' }}>
                {formatDuration(seg.totalMinutes)} ({seg.pct}%)
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function EmployeeHoursChart({ data }: { data: EmployeeBarItem[] }) {
  const top = data.filter((d) => d.totalMinutes > 0).slice(0, 8)
  if (top.length === 0) {
    return <EmptyState message="No employee hours logged in this period." />
  }

  const maxMinutes = Math.max(60, ...top.map((d) => d.totalMinutes))

  return (
    <div className="space-y-3">
      {top.map((emp) => {
        const totalPct = Math.max(2, (emp.totalMinutes / maxMinutes) * 100)
        const billablePct =
          emp.totalMinutes > 0 ? (emp.billableMinutes / emp.totalMinutes) * 100 : 0
        return (
          <div key={emp.userId} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium truncate" style={{ color: 'var(--ink)' }}>
                {emp.name}
              </span>
              <span className="font-mono-tabular shrink-0" style={{ color: 'var(--ink-muted)' }}>
                {formatDuration(emp.totalMinutes)}
              </span>
            </div>
            <div
              className="h-2.5 w-full rounded-full overflow-hidden"
              style={{ background: 'var(--surface-elevated)' }}
            >
              <div
                className="h-full rounded-full relative overflow-hidden"
                style={{ width: `${totalPct}%`, background: 'var(--accent)' }}
              >
                {billablePct > 0 && (
                  <div
                    className="h-full"
                    style={{ width: `${billablePct}%`, background: 'var(--covered)' }}
                  />
                )}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function LeaveBreakdownChart({ data }: { data: LeaveTypeSlice[] }) {
  if (data.length === 0) {
    return <EmptyState message="No leave recorded in this period." />
  }

  const totalHours = Math.max(
    1,
    data.reduce((sum, d) => sum + d.totalHours, 0),
  )

  return (
    <div className="space-y-3">
      {data.map((row, idx) => {
        const pct = Math.round((row.totalHours / totalHours) * 100)
        const color = SLICE_COLORS[idx % SLICE_COLORS.length] ?? 'var(--covered)'
        return (
          <div key={row.type} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: 'var(--ink)' }}>
                {LEAVE_TYPE_LABELS[row.type] ?? row.type}
              </span>
              <span className="font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
                {row.totalHours.toFixed(1)}h · {row.entryCount} entries ({pct}%)
              </span>
            </div>
            <div
              className="h-2 w-full rounded-full overflow-hidden"
              style={{ background: 'var(--surface-elevated)' }}
            >
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.max(3, pct)}%`, background: color }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
