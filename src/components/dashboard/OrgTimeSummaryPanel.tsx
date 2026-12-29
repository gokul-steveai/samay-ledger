'use client'

import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import {
  CategoryDonutChart,
  DailyVelocityChart,
  EmployeeHoursChart,
  LeaveBreakdownChart,
  type CategorySlice,
  type DailyTrendPoint,
  type LeaveTypeSlice,
} from '@/components/dashboard/AdminCharts'
import { EmptyState } from '@/components/ui/EmptyState'
import { MetricCard } from '@/components/ui/MetricCard'
import { API_ROUTES } from '@/core/config/constants'
import { ROLE_LABELS, type Role } from '@/core/config/rbac'
import { formatDuration } from '@/core/utils/date'

interface EmployeeSummary {
  userId: string
  name: string
  email: string
  role: string
  totalMinutes: number
  billableMinutes: number
  sessionCount: number
  lastWorkedDate: string | null
  leaveHours: number
  leaveCount: number
}

interface SummaryResponse {
  organization: { id: string; name: string; slug: string } | null
  range: { from: string; to: string }
  totals: {
    totalMinutes: number
    billableMinutes: number
    sessionCount: number
    leaveHours: number
    activeEmployees: number
  }
  employees: EmployeeSummary[]
  dailyTrend?: DailyTrendPoint[]
  byCategory?: CategorySlice[]
  leaveByType?: LeaveTypeSlice[]
}

function formatDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getMonthRange(): { from: string; to: string } {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const lastDay = new Date(y, now.getMonth() + 1, 0).getDate()
  return {
    from: `${y}-${m}-01`,
    to: `${y}-${m}-${String(lastDay).padStart(2, '0')}`,
  }
}

function getDaysAgoRange(days: number): { from: string; to: string } {
  const end = new Date()
  const start = new Date()
  start.setDate(end.getDate() - (days - 1))
  return { from: formatDateKey(start), to: formatDateKey(end) }
}

export function OrgTimeSummaryPanel() {
  const [range, setRange] = useState(() => getMonthRange())
  const [data, setData] = useState<SummaryResponse | null>(null)
  const [loading, setLoading] = useState(true)

  const loadSummary = useCallback(async (from: string, to: string) => {
    setLoading(true)
    try {
      const res = await fetch(
        `${API_ROUTES.ADMIN_TIME_SUMMARY}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
        { cache: 'no-store' },
      )
      const json = (await res.json()) as SummaryResponse & { error?: string }
      if (!res.ok) {
        toast.error(json.error ?? 'Unable to load time summary')
        return
      }
      setData(json)
    } catch {
      toast.error('Network error loading time summary')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    fetch(
      `${API_ROUTES.ADMIN_TIME_SUMMARY}?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`,
      { cache: 'no-store' },
    )
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(
        ({
          ok,
          json,
        }: {
          ok: boolean
          json: SummaryResponse & { error?: string }
        }) => {
          if (!active) return
          if (!ok) {
            toast.error(json.error ?? 'Unable to load time summary')
            return
          }
          setData(json)
        },
      )
      .catch(() => {
        if (active) toast.error('Network error loading time summary')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [range.from, range.to])

  const totals = data?.totals
  const totalMinutes = totals?.totalMinutes ?? 0
  const billableMinutes = totals?.billableMinutes ?? 0
  const billablePct =
    totalMinutes > 0 ? Math.round((billableMinutes / totalMinutes) * 100) : 0
  const activeDays = data?.dailyTrend?.length ?? 0
  const avgDailyMinutes = activeDays > 0 ? Math.round(totalMinutes / activeDays) : 0

  return (
    <div className="space-y-4">
      <div className="chrono-card flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Organization Analytics
          </h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
            {data?.organization
              ? `${data.organization.name} · live PostgreSQL telemetry`
              : 'Live PostgreSQL telemetry'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-lg border p-0.5 text-[11px]"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <button
              type="button"
              onClick={() => setRange(getDaysAgoRange(7))}
              className="px-2 py-1 rounded-md cursor-pointer"
              style={{ color: 'var(--ink-muted)' }}
            >
              7d
            </button>
            <button
              type="button"
              onClick={() => setRange(getDaysAgoRange(30))}
              className="px-2 py-1 rounded-md cursor-pointer"
              style={{ color: 'var(--ink-muted)' }}
            >
              30d
            </button>
            <button
              type="button"
              onClick={() => setRange(getMonthRange())}
              className="px-2 py-1 rounded-md cursor-pointer"
              style={{ color: 'var(--ink-muted)' }}
            >
              Month
            </button>
          </div>
          <input
            type="date"
            value={range.from}
            onChange={(e) => setRange((prev) => ({ ...prev, from: e.target.value }))}
            className="rounded-lg border px-2.5 py-1.5 text-xs font-mono-tabular outline-none"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          />
          <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            to
          </span>
          <input
            type="date"
            value={range.to}
            onChange={(e) => setRange((prev) => ({ ...prev, to: e.target.value }))}
            className="rounded-lg border px-2.5 py-1.5 text-xs font-mono-tabular outline-none"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          />
          <button
            type="button"
            onClick={() => void loadSummary(range.from, range.to)}
            className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
            aria-label="Refresh analytics"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <MetricCard
          label="Total Logged"
          value={formatDuration(totalMinutes)}
          sub={`${totals?.sessionCount ?? 0} sessions`}
          color="var(--accent)"
        />
        <MetricCard
          label="Billable Time"
          value={formatDuration(billableMinutes)}
          sub={`${billablePct}% of total`}
          color="var(--covered)"
        />
        <MetricCard
          label="Daily Average"
          value={formatDuration(avgDailyMinutes)}
          sub={`across ${activeDays} active days`}
        />
        <MetricCard
          label="Active Employees"
          value={String(totals?.activeEmployees ?? 0)}
          sub={`of ${data?.employees.length ?? 0} total`}
          color="var(--covered)"
        />
        <MetricCard
          label="Leave Credited"
          value={`${(totals?.leaveHours ?? 0).toFixed(1)}h`}
          sub="approved and pending"
        />
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="chrono-card lg:col-span-7 space-y-3">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Daily Hours Velocity
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              Total vs billable hours logged per day
            </p>
          </div>
          <DailyVelocityChart data={data?.dailyTrend ?? []} />
        </div>

        <div className="chrono-card lg:col-span-5 space-y-3">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Category Allocation
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              Time distribution across work categories
            </p>
          </div>
          <CategoryDonutChart
            data={data?.byCategory ?? []}
            totalMinutes={totalMinutes}
          />
        </div>
      </div>

      {/* Secondary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="chrono-card lg:col-span-7 space-y-3">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Hours by Employee
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              Top contributors (billable overlaid on total)
            </p>
          </div>
          <EmployeeHoursChart data={data?.employees ?? []} />
        </div>

        <div className="chrono-card lg:col-span-5 space-y-3">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Leave Distribution
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              Hours taken by leave category
            </p>
          </div>
          <LeaveBreakdownChart data={data?.leaveByType ?? []} />
        </div>
      </div>

      {/* Detailed Employee Breakdown Table */}
      <div className="chrono-card overflow-x-auto">
        <h3 className="text-sm font-semibold mb-3" style={{ color: 'var(--ink)' }}>
          Employee Breakdown
        </h3>
        {loading && !data ? (
          <EmptyState message="Loading organization time summary..." />
        ) : !data || data.employees.length === 0 ? (
          <EmptyState message="No employees found for this organization." />
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr
                className="border-b font-mono-tabular text-[11px] uppercase tracking-wider"
                style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
              >
                <th className="py-2 pr-3">Employee</th>
                <th className="py-2 px-3">Role</th>
                <th className="py-2 px-3 text-right">Logged</th>
                <th className="py-2 px-3 text-right">Billable</th>
                <th className="py-2 px-3 text-right">Sessions</th>
                <th className="py-2 px-3 text-right">Leave</th>
                <th className="py-2 pl-3 text-right">Last Active</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {data.employees.map((emp) => (
                <tr key={emp.userId}>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold" style={{ color: 'var(--ink)' }}>
                      {emp.name}
                    </div>
                    <div
                      className="font-mono-tabular text-[11px]"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      {emp.email}
                    </div>
                  </td>
                  <td className="py-2.5 px-3" style={{ color: 'var(--ink-muted)' }}>
                    {ROLE_LABELS[emp.role as Role] ?? emp.role}
                  </td>
                  <td
                    className="py-2.5 px-3 text-right font-mono-tabular font-medium"
                    style={{ color: 'var(--ink)' }}
                  >
                    {formatDuration(emp.totalMinutes)}
                  </td>
                  <td
                    className="py-2.5 px-3 text-right font-mono-tabular"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {formatDuration(emp.billableMinutes)}
                  </td>
                  <td
                    className="py-2.5 px-3 text-right font-mono-tabular"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {emp.sessionCount}
                  </td>
                  <td
                    className="py-2.5 px-3 text-right font-mono-tabular"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {emp.leaveHours.toFixed(1)}h
                  </td>
                  <td
                    className="py-2.5 pl-3 text-right font-mono-tabular"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {emp.lastWorkedDate ?? 'None'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
