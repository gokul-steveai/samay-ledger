'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Clock, Lock, Palmtree } from 'lucide-react'
import { toast } from 'sonner'
import type { OrgLeaveApprovalRow } from '@/components/approvals/LeaveApprovalsTable'
import { MetricCard } from '@/components/ui/MetricCard'
import { PageHeader } from '@/components/ui/PageHeader'
import { SegmentedTabs, type TabOption } from '@/components/ui/SegmentedTabs'
import { API_ROUTES, PAGE_COPY, ROUTES } from '@/core/config/constants'
import type { RegularizationItem } from '@/modules/approvals/domain'
import { useAuthStore } from '@/stores/useAuthStore'

const LeaveApprovalsTable = dynamic(() =>
  import('@/components/approvals/LeaveApprovalsTable').then((mod) => mod.LeaveApprovalsTable),
)
const RegularizationApprovalsTable = dynamic(() =>
  import('@/components/approvals/RegularizationApprovalsTable').then(
    (mod) => mod.RegularizationApprovalsTable,
  ),
)

type ApprovalTab = 'leaves' | 'regularizations'

const APPROVAL_TABS: readonly TabOption<ApprovalTab>[] = [
  { value: 'leaves', label: 'Leave Requests', icon: Palmtree },
  { value: 'regularizations', label: 'Regularizations', icon: Clock },
]

export default function ApprovalsInboxPage() {
  const authHydrated = useAuthStore((state) => state.hydrated)
  const canManage = useAuthStore((state) => state.can('members:manage'))

  const [tab, setTab] = useState<ApprovalTab>('leaves')
  const [leaves, setLeaves] = useState<OrgLeaveApprovalRow[]>([])
  const [regularizations, setRegularizations] = useState<RegularizationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    if (!canManage) return
    let active = true
    Promise.all([
      fetch(API_ROUTES.ADMIN_LEAVES).then((res) => res.json()),
      fetch(`${API_ROUTES.HRMS_REGULARIZATIONS}?scope=org`).then((res) => res.json()),
    ])
      .then(([leaveData, regData]) => {
        if (!active) return
        setLeaves((leaveData as { leaves?: OrgLeaveApprovalRow[] }).leaves ?? [])
        setRegularizations(
          (regData as { regularizations?: RegularizationItem[] }).regularizations ?? [],
        )
        setLoading(false)
      })
      .catch(() => {
        if (!active) return
        toast.error('Unable to load approvals inbox.')
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [canManage, reloadTick])

  const handleReviewLeave = async (leaveId: string, status: 'approved' | 'rejected') => {
    try {
      const res = await fetch(API_ROUTES.ADMIN_LEAVES, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'review', leaveId, status }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? 'Failed to review leave request.')
        return
      }
      toast.success(`Leave ${status}`)
      setReloadTick((tick) => tick + 1)
    } catch {
      toast.error('Network error reviewing leave request.')
    }
  }

  const handleReviewRegularization = async (id: string, status: 'approved' | 'rejected') => {
    try {
      const res = await fetch(API_ROUTES.HRMS_REGULARIZATIONS, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? 'Failed to review regularization.')
        return
      }
      toast.success(`Regularization ${status}`)
      setReloadTick((tick) => tick + 1)
    } catch {
      toast.error('Network error reviewing regularization.')
    }
  }

  if (authHydrated && !canManage) {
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
            <p className="text-xs mt-1" style={{ color: 'var(--ink-muted)' }}>
              Only admins and managers can review organization approvals.
            </p>
          </div>
          <Link href={ROUTES.DASHBOARD} className="chrono-btn-ghost inline-flex px-3.5 py-2 text-xs">
            Back to Home
          </Link>
        </div>
      </div>
    )
  }

  const pendingLeaves = leaves.filter((row) => row.status === 'pending').length
  const pendingRegs = regularizations.filter((row) => row.status === 'pending').length

  return (
    <div className="space-y-6">
      <PageHeader
        title={PAGE_COPY.APPROVALS.title}
        description={PAGE_COPY.APPROVALS.description}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard label="Pending Leaves" value={String(pendingLeaves)} />
        <MetricCard label="Pending Regularizations" value={String(pendingRegs)} />
        <MetricCard label="Total Leave Requests" value={String(leaves.length)} />
        <MetricCard label="Total Regularizations" value={String(regularizations.length)} />
      </div>

      <SegmentedTabs options={APPROVAL_TABS} value={tab} onChange={setTab} />

      {loading ? (
        <p className="font-mono-tabular text-xs" style={{ color: 'var(--ink-muted)' }}>
          Loading approvals...
        </p>
      ) : tab === 'leaves' ? (
        <LeaveApprovalsTable
          leaves={leaves}
          onReview={(leaveId, status) => void handleReviewLeave(leaveId, status)}
        />
      ) : (
        <RegularizationApprovalsTable
          items={regularizations}
          onReview={(id, status) => void handleReviewRegularization(id, status)}
        />
      )}
    </div>
  )
}
