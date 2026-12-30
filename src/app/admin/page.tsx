'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import {
  BarChart3,
  Building2,
  Clock,
  Lock,
  Mail,
  MailPlus,
  Palmtree,
  ScrollText,
  Settings2,
  ShieldCheck,
  Users,
} from 'lucide-react'
import type { HealthStatus } from '@/components/dashboard/AdminOperationsPanel'
import { PageHeader } from '@/components/ui/PageHeader'
import { SegmentedTabs, type TabOption } from '@/components/ui/SegmentedTabs'
import { API_ROUTES, COMMON_COPY, PAGE_COPY, ROUTES } from '@/core/config/constants'
import { isSuperAdminUser, ROLE_LABELS } from '@/core/config/rbac'
import { useAuthStore } from '@/stores/useAuthStore'
import { useChronoStore } from '@/stores/useChronoStore'

const TabLoading = () => (
  <p className="font-mono-tabular text-xs py-6" style={{ color: 'var(--ink-muted)' }}>
    Loading panel...
  </p>
)

const AdminOperationsPanel = dynamic(
  () => import('@/components/dashboard/AdminOperationsPanel').then((mod) => mod.AdminOperationsPanel),
  { loading: TabLoading },
)
const OrgAuditLogsPanel = dynamic(
  () => import('@/components/dashboard/OrgAuditLogsPanel').then((mod) => mod.OrgAuditLogsPanel),
  { loading: TabLoading },
)
const OrgDepartmentsPanel = dynamic(
  () => import('@/components/dashboard/OrgDepartmentsPanel').then((mod) => mod.OrgDepartmentsPanel),
  { loading: TabLoading },
)
const OrgEmailAlertsPanel = dynamic(
  () => import('@/components/dashboard/OrgEmailAlertsPanel').then((mod) => mod.OrgEmailAlertsPanel),
  { loading: TabLoading },
)
const OrgInvitesPanel = dynamic(
  () => import('@/components/dashboard/OrgInvitesPanel').then((mod) => mod.OrgInvitesPanel),
  { loading: TabLoading },
)
const OrgLeavesPanel = dynamic(
  () => import('@/components/dashboard/OrgLeavesPanel').then((mod) => mod.OrgLeavesPanel),
  { loading: TabLoading },
)
const OrgPoliciesPanel = dynamic(
  () => import('@/components/dashboard/OrgPoliciesPanel').then((mod) => mod.OrgPoliciesPanel),
  { loading: TabLoading },
)
const OrgTimeSummaryPanel = dynamic(
  () => import('@/components/dashboard/OrgTimeSummaryPanel').then((mod) => mod.OrgTimeSummaryPanel),
  { loading: TabLoading },
)
const OrgTimesheetsPanel = dynamic(
  () => import('@/components/dashboard/OrgTimesheetsPanel').then((mod) => mod.OrgTimesheetsPanel),
  { loading: TabLoading },
)

type AdminTab =
  | 'overview'
  | 'time-summary'
  | 'timesheets'
  | 'leaves'
  | 'departments'
  | 'policies'
  | 'email-alerts'
  | 'invitations'
  | 'logs'

const ADMIN_TABS: readonly TabOption<AdminTab>[] = [
  { value: 'time-summary', label: 'Analytics', icon: BarChart3 },
  { value: 'overview', label: 'Overview', icon: Users },
  { value: 'departments', label: 'Departments', icon: Building2 },
  { value: 'timesheets', label: 'Timesheets', icon: Clock },
  { value: 'leaves', label: 'Leaves', icon: Palmtree },
  { value: 'policies', label: 'Policies', icon: Settings2 },
  { value: 'email-alerts', label: 'Email Alerts', icon: Mail },
  { value: 'invitations', label: 'Orgs & Invites', icon: MailPlus },
  { value: 'logs', label: 'Audit Logs', icon: ScrollText },
]

const VALID_ADMIN_TABS = new Set<AdminTab>(ADMIN_TABS.map((item) => item.value))

function getInitialTab(): AdminTab {
  if (typeof window === 'undefined') return 'time-summary'
  const requested = new URLSearchParams(window.location.search).get('tab') as AdminTab | null
  return requested && VALID_ADMIN_TABS.has(requested) ? requested : 'time-summary'
}

export default function AdminDashboardPage() {
  const digestLogs = useChronoStore((state) => state.digestLogs)
  const authHydrated = useAuthStore((state) => state.hydrated)
  const authUser = useAuthStore((state) => state.user)
  const members = useAuthStore((state) => state.members)
  const hydrateAuth = useAuthStore((state) => state.hydrate)
  const changeMemberRole = useAuthStore((state) => state.changeMemberRole)
  const canAdmin = useAuthStore((state) => state.can('members:manage'))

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

  const [tab, setTab] = useState<AdminTab>(getInitialTab)
  const [health, setHealth] = useState<HealthStatus | null>(null)

  useEffect(() => {
    let active = true
    fetch(API_ROUTES.HEALTH)
      .then((res) => res.json())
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
      {tab === 'departments' && <OrgDepartmentsPanel />}
      {tab === 'timesheets' && <OrgTimesheetsPanel />}
      {tab === 'leaves' && <OrgLeavesPanel />}
      {tab === 'policies' && <OrgPoliciesPanel />}
      {tab === 'email-alerts' && <OrgEmailAlertsPanel />}
      {tab === 'invitations' && (
        <OrgInvitesPanel
          isSuperAdmin={Boolean(authUser && isSuperAdminUser(authUser))}
        />
      )}
      {tab === 'logs' && <OrgAuditLogsPanel />}
    </div>
  )
}
