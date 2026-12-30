'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { ArrowUpRight, CalendarRange, Palmtree } from 'lucide-react'
import { AdminQuickActionsBar } from '@/components/dashboard/AdminQuickActionsBar'
import { AnnouncementsCard } from '@/components/dashboard/AnnouncementsCard'
import { UpcomingHolidaysCard } from '@/components/dashboard/UpcomingHolidaysCard'
import { UserTelemetryPanel } from '@/components/dashboard/UserTelemetryPanel'
import { PageHeader } from '@/components/ui/PageHeader'
import { PAGE_COPY, ROUTES } from '@/core/config/constants'
import { computeUserAnalytics } from '@/core/utils/analytics'
import { getTodayKey } from '@/core/utils/date'
import { useAuthStore } from '@/stores/useAuthStore'
import { useChronoStore } from '@/stores/useChronoStore'

export default function UserDashboardPage() {
  const hydrated = useChronoStore((state) => state.hydrated)
  const sessions = useChronoStore((state) => state.sessions)
  const leaves = useChronoStore((state) => state.leaves)
  const leaveBalances = useChronoStore((state) => state.leaveBalances)
  const holidays = useChronoStore((state) => state.holidays)
  const settings = useChronoStore((state) => state.settings)
  const authUser = useAuthStore((state) => state.user)
  const canManage = useAuthStore((state) => state.can('members:manage'))

  const [nowMs] = useState(() => Date.now())
  const todayKey = hydrated ? getTodayKey() : '2026-12-28'

  const holidayDates = useMemo(
    () => new Set(holidays.map((holiday) => holiday.holidayDate)),
    [holidays],
  )
  const upcomingHolidays = useMemo(
    () =>
      [...holidays]
        .filter((holiday) => holiday.holidayDate >= todayKey)
        .sort((first, second) => first.holidayDate.localeCompare(second.holidayDate))
        .slice(0, 4),
    [holidays, todayKey],
  )

  const analytics = useMemo(
    () => computeUserAnalytics(sessions, leaves, settings, todayKey, nowMs, holidayDates),
    [sessions, leaves, settings, todayKey, nowMs, holidayDates],
  )

  const firstName = authUser?.name?.split(' ')[0]

  return (
    <div className="space-y-6">
      <PageHeader
        title={firstName ? `Welcome back, ${firstName}` : PAGE_COPY.DASHBOARD.title}
        description={PAGE_COPY.DASHBOARD.description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={ROUTES.LEAVE}
              className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Palmtree className="h-3.5 w-3.5" /> Apply Leave
            </Link>
            <Link
              href={ROUTES.HOME}
              className="chrono-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <CalendarRange className="h-3.5 w-3.5" /> {PAGE_COPY.DASHBOARD.logTimeAction}
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        }
      />

      {canManage && <AdminQuickActionsBar />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="chrono-card space-y-3">
          <div className="flex items-center justify-between">
            <h2
              className="text-xs font-semibold uppercase tracking-wide"
              style={{ color: 'var(--ink-muted)' }}
            >
              Leave Balances
            </h2>
            <Link
              href={ROUTES.LEAVE}
              className="text-[11px] font-medium"
              style={{ color: 'var(--accent)' }}
            >
              View all
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div
              className="rounded-xl border p-3"
              style={{ borderColor: 'var(--border)', background: 'var(--surface-elevated)' }}
            >
              <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                PTO
              </p>
              <p
                className="font-mono-tabular text-xl font-semibold mt-0.5"
                style={{ color: 'var(--covered)' }}
              >
                {leaveBalances.pto ?? 0}d
              </p>
            </div>
            <div
              className="rounded-xl border p-3"
              style={{ borderColor: 'var(--border)', background: 'var(--surface-elevated)' }}
            >
              <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                Sick Leave
              </p>
              <p
                className="font-mono-tabular text-xl font-semibold mt-0.5"
                style={{ color: 'var(--warning)' }}
              >
                {leaveBalances.sick ?? 0}d
              </p>
            </div>
          </div>
        </section>

        <UpcomingHolidaysCard holidays={upcomingHolidays} />
        <AnnouncementsCard canManage={canManage} />
      </div>

      <UserTelemetryPanel analytics={analytics} sessions={sessions} />
    </div>
  )
}
