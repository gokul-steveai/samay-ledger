'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import {
  BarChart3,
  Clock,
  Lock,
  MailPlus,
  Palmtree,
  ScrollText,
  Settings2,
  ShieldCheck,
  Users,
} from 'lucide-react'
import {
  AdminOperationsPanel,
  type HealthStatus,
} from '@/components/dashboard/AdminOperationsPanel'
import { OrgAuditLogsPanel } from '@/components/dashboard/OrgAuditLogsPanel'
import { OrgInvitesPanel } from '@/components/dashboard/OrgInvitesPanel'
import { OrgLeavesPanel } from '@/components/dashboard/OrgLeavesPanel'
import { OrgPoliciesPanel } from '@/components/dashboard/OrgPoliciesPanel'
import { OrgTimeSummaryPanel } from '@/components/dashboard/OrgTimeSummaryPanel'
import { OrgTimesheetsPanel } from '@/components/dashboard/OrgTimesheetsPanel'
import { PageHeader } from '@/components/ui/PageHeader'
import { SegmentedTabs, type TabOption } from '@/components/ui/SegmentedTabs'
import { API_ROUTES, COMMON_COPY, PAGE_COPY, ROUTES } from '@/core/config/constants'
import { isSuperAdminUser, ROLE_LABELS } from '@/core/config/rbac'
import { useAuthStore } from '@/stores/useAuthStore'
import { useChronoStore } from '@/stores/useChronoStore'

type AdminTab =
  | 'overview'
  | 'time-summary'
  | 'timesheets'
  | 'leaves'
  | 'policies'
  | 'invitations'
  | 'logs'

const ADMIN_TABS: readonly TabOption<AdminTab>[] = [
  { value: 'time-summary', label: 'Analytics', icon: BarChart3 },
  { value: 'overview', label: 'Overview', icon: Users },
  { value: 'timesheets', label: 'Timesheets', icon: Clock },
  { value: 'leaves', label: 'Leaves', icon: Palmtree },
  { value: 'policies', label: 'Policies', icon: Settings2 },
  { value: 'invitations', label: 'Orgs & Invites', icon: MailPlus },
  { value: 'logs', label: 'Audit Logs', icon: ScrollText },
]

export default function AdminDashboardPage() {
  const digestLogs = useChronoStore((s) => s.digestLogs)
  const authHydrated = useAuthStore((s) => s.hydrated)
  const authUser = useAuthStore((s) => s.user)
  const members = useAuthStore((s) => s.members)
  const hydrateAuth = useAuthStore((s) => s.hydrate)
  const changeMemberRole = useAuthStore((s) => s.changeMemberRole)
  const canAdmin = useAuthStore((s) => s.can('members:manage'))

  const handleRemoveUser = async (userId: string) => {
    try {
      const res = await fetch(
        `${API_ROUTES.ADMIN_USERS}?id=${encodeURIComponent(userId)}`,
        { method: 'DELETE' },
      )
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error ?? 'Unable to remove user' }
      }
      await hydrateAuth()
      return { ok: true }
    } catch {
      return { ok: false, error: 'Network error removing user' }
    }
  }

  const [tab, setTab] = useState<AdminTab>('time-summary')
  const [health, setHealth] = useState<HealthStatus | null>(null)

  useEffect(() => {
    let active = true
    fetch(API_ROUTES.HEALTH)
      .then((r) => r.json())
      .then((data: HealthStatus) => {
        if (active) setHealth(data)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  if (authHydrated && !canAdmin) {
    return (
      <div className="mx-auto max-w-md py-16">
        <div className="chrono-card text-center space-y-4">
          <div
            className="mx-auto grid h-11 w-11 place-items-center rounded-xl"
            style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}
          >
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold" style={{ color: 'var(--ink)' }}>
              {PAGE_COPY.ADMIN.restrictedTitle}
            </h1>
            <p className="text-xs mt-1 font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
              {PAGE_COPY.ADMIN.restrictedHint}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2">
            <Link href={ROUTES.DASHBOARD} className="chrono-btn-ghost px-3.5 py-2 text-xs">
              {PAGE_COPY.DASHBOARD.title}
            </Link>
            <Link href={ROUTES.LOGIN} className="chrono-btn-primary px-3.5 py-2 text-xs">
              {COMMON_COPY.SIGN_IN}
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={PAGE_COPY.ADMIN.title}
        description={PAGE_COPY.ADMIN.description}
        actions={
          <span
            className="chrono-pill inline-flex items-center gap-1.5 border font-mono-tabular"
            style={{
              background: 'var(--accent-soft)',
              borderColor: 'var(--accent)',
              color: 'var(--accent)',
            }}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {authUser ? ROLE_LABELS[authUser.role] : ROLE_LABELS.admin}
          </span>
        }
      />

      <div className="overflow-x-auto">
        <SegmentedTabs options={ADMIN_TABS} value={tab} onChange={setTab} />
      </div>

      {tab === 'overview' && (
        <AdminOperationsPanel
          authUser={authUser}
          members={members}
          digestLogs={digestLogs}
          health={health}
          canAdmin={canAdmin}
          onChangeRole={changeMemberRole}
          onRemoveUser={handleRemoveUser}
        />
      )}
      {tab === 'time-summary' && <OrgTimeSummaryPanel />}
      {tab === 'timesheets' && <OrgTimesheetsPanel />}
      {tab === 'leaves' && <OrgLeavesPanel />}
      {tab === 'policies' && <OrgPoliciesPanel />}
      {tab === 'invitations' && (
        <OrgInvitesPanel
          isSuperAdmin={Boolean(authUser && isSuperAdminUser(authUser))}
        />
      )}
      {tab === 'logs' && <OrgAuditLogsPanel />}
    </div>
  )
}
