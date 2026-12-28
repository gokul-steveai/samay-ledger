'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { ArrowUpRight, CalendarRange, Mail } from 'lucide-react'
import { UserTelemetryPanel } from '@/components/dashboard/UserTelemetryPanel'
import { PageHeader } from '@/components/ui/PageHeader'
import { PAGE_COPY, ROUTES } from '@/core/config/constants'
import { computeUserAnalytics } from '@/core/utils/analytics'
import { getTodayKey } from '@/core/utils/date'
import { useAuthStore } from '@/stores/useAuthStore'
import { useChronoStore } from '@/stores/useChronoStore'

export default function UserDashboardPage() {
  const hydrated = useChronoStore((s) => s.hydrated)
  const sessions = useChronoStore((s) => s.sessions)
  const leaves = useChronoStore((s) => s.leaves)
  const settings = useChronoStore((s) => s.settings)
  const authUser = useAuthStore((s) => s.user)

  const [nowMs] = useState(() => Date.now())
  const todayKey = hydrated ? getTodayKey() : '2026-12-28'

  const analytics = useMemo(
    () => computeUserAnalytics(sessions, leaves, settings, todayKey, nowMs),
    [sessions, leaves, settings, todayKey, nowMs],
  )

  const firstName = authUser?.name?.split(' ')[0]

  return (
    <div className="space-y-6">
      <PageHeader
        title={firstName ? `Welcome, ${firstName}` : PAGE_COPY.DASHBOARD.title}
        description={PAGE_COPY.DASHBOARD.description}
        actions={
          <div className="flex items-center gap-2">
            <Link
              href={ROUTES.HOME}
              className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <CalendarRange className="h-3.5 w-3.5" /> {PAGE_COPY.DASHBOARD.logTimeAction}
            </Link>
            <Link
              href={ROUTES.INSIGHTS}
              className="chrono-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Mail className="h-3.5 w-3.5" /> {PAGE_COPY.DASHBOARD.reportsAction}
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        }
      />

      <UserTelemetryPanel analytics={analytics} sessions={sessions} />
    </div>
  )
}
