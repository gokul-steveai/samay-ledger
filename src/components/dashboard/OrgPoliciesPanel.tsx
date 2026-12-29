'use client'

import { useEffect, useState } from 'react'
import { Save } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/ui/EmptyState'
import { API_ROUTES } from '@/core/config/constants'

interface WorkPolicy {
  timezone: string
  weekStartsOn: 0 | 1
  monHours: number
  tueHours: number
  wedHours: number
  thuHours: number
  friHours: number
  satHours: number
  sunHours: number
}

interface LeaveAccrualPolicy {
  leaveType: 'pto' | 'sick' | 'holiday' | 'half_day'
  accrualDaysPerMonth: number
  annualCapDays: number
  carryForwardLimitDays: number
}

const DAY_FIELDS: Array<{ key: keyof Pick<
  WorkPolicy,
  'monHours' | 'tueHours' | 'wedHours' | 'thuHours' | 'friHours' | 'satHours' | 'sunHours'
>; label: string }> = [
  { key: 'monHours', label: 'Mon' },
  { key: 'tueHours', label: 'Tue' },
  { key: 'wedHours', label: 'Wed' },
  { key: 'thuHours', label: 'Thu' },
  { key: 'friHours', label: 'Fri' },
  { key: 'satHours', label: 'Sat' },
  { key: 'sunHours', label: 'Sun' },
]

const LEAVE_LABELS: Record<LeaveAccrualPolicy['leaveType'], string> = {
  pto: 'Paid Time Off',
  sick: 'Sick Leave',
  half_day: 'Half Day',
  holiday: 'Public Holiday',
}

const DEFAULT_POLICIES: LeaveAccrualPolicy[] = [
  { leaveType: 'pto', accrualDaysPerMonth: 1.5, annualCapDays: 18, carryForwardLimitDays: 5 },
  { leaveType: 'sick', accrualDaysPerMonth: 1, annualCapDays: 12, carryForwardLimitDays: 0 },
  { leaveType: 'half_day', accrualDaysPerMonth: 0.5, annualCapDays: 6, carryForwardLimitDays: 0 },
  { leaveType: 'holiday', accrualDaysPerMonth: 0, annualCapDays: 0, carryForwardLimitDays: 0 },
]

export function OrgPoliciesPanel() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [orgName, setOrgName] = useState('')
  const [workPolicy, setWorkPolicy] = useState<WorkPolicy | null>(null)
  const [accruals, setAccruals] = useState<LeaveAccrualPolicy[]>(DEFAULT_POLICIES)

  useEffect(() => {
    let active = true
    fetch(API_ROUTES.ADMIN_POLICIES, { cache: 'no-store' })
      .then((r) => r.json())
      .then((json: {
        organization?: { name: string } | null
        workPolicy?: WorkPolicy
        leaveAccrualPolicies?: LeaveAccrualPolicy[]
        error?: string
      }) => {
        if (!active) return
        if (json.error) {
          toast.error(json.error)
          return
        }
        setOrgName(json.organization?.name ?? '')
        if (json.workPolicy) setWorkPolicy(json.workPolicy)
        if (json.leaveAccrualPolicies && json.leaveAccrualPolicies.length > 0) {
          const map = new Map(json.leaveAccrualPolicies.map((p) => [p.leaveType, p]))
          setAccruals(
            DEFAULT_POLICIES.map((base) => map.get(base.leaveType) ?? base),
          )
        }
      })
      .catch(() => {
        if (active) toast.error('Unable to load organization policies')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleSave = async () => {
    if (!workPolicy) return
    setSaving(true)
    try {
      const res = await fetch(API_ROUTES.ADMIN_POLICIES, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationName: orgName.trim() || undefined,
          workPolicy,
          leaveAccrualPolicies: accruals,
        }),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? 'Failed to save policies')
        return
      }
      toast.success('Organization policies saved')
    } catch {
      toast.error('Network error saving policies')
    } finally {
      setSaving(false)
    }
  }

  if (loading || !workPolicy) {
    return (
      <div className="chrono-card">
        <EmptyState message="Loading organization policies..." />
      </div>
    )
  }

  const updateAccrual = (
    leaveType: LeaveAccrualPolicy['leaveType'],
    field: 'accrualDaysPerMonth' | 'annualCapDays' | 'carryForwardLimitDays',
    value: number,
  ) => {
    setAccruals((prev) =>
      prev.map((row) =>
        row.leaveType === leaveType ? { ...row, [field]: Number.isFinite(value) ? value : 0 } : row,
      ),
    )
  }

  return (
    <div className="space-y-4">
      <div className="chrono-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Organization &amp; Working Schedule
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              Define default working days, daily hours, and timezone for all employees.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="chrono-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Policies'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="block">
            <span
              className="text-[11px] font-mono-tabular uppercase tracking-wider block mb-1"
              style={{ color: 'var(--ink-muted)' }}
            >
              Organization Name
            </span>
            <input
              type="text"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{
                background: 'var(--canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink)',
              }}
            />
          </label>
          <label className="block">
            <span
              className="text-[11px] font-mono-tabular uppercase tracking-wider block mb-1"
              style={{ color: 'var(--ink-muted)' }}
            >
              Default Timezone
            </span>
            <input
              type="text"
              value={workPolicy.timezone}
              onChange={(e) =>
                setWorkPolicy((prev) => (prev ? { ...prev, timezone: e.target.value } : prev))
              }
              placeholder="UTC"
              className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tabular outline-none"
              style={{
                background: 'var(--canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink)',
              }}
            />
          </label>
          <label className="block">
            <span
              className="text-[11px] font-mono-tabular uppercase tracking-wider block mb-1"
              style={{ color: 'var(--ink-muted)' }}
            >
              Week Starts On
            </span>
            <select
              value={workPolicy.weekStartsOn}
              onChange={(e) =>
                setWorkPolicy((prev) =>
                  prev
                    ? { ...prev, weekStartsOn: Number(e.target.value) === 0 ? 0 : 1 }
                    : prev,
                )
              }
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{
                background: 'var(--canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink)',
              }}
            >
              <option value={1}>Monday</option>
              <option value={0}>Sunday</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {DAY_FIELDS.map((d) => (
            <label key={d.key} className="block">
              <span
                className="text-[11px] font-mono-tabular uppercase block mb-1"
                style={{ color: 'var(--ink-muted)' }}
              >
                {d.label} (hrs)
              </span>
              <input
                type="number"
                min={0}
                max={24}
                step={0.5}
                value={workPolicy[d.key]}
                onChange={(e) =>
                  setWorkPolicy((prev) =>
                    prev
                      ? { ...prev, [d.key]: Math.max(0, Math.min(24, Number(e.target.value))) }
                      : prev,
                  )
                }
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono-tabular outline-none"
                style={{
                  background: 'var(--canvas)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink)',
                }}
              />
            </label>
          ))}
        </div>
      </div>

      <div className="chrono-card overflow-x-auto">
        <h2 className="text-sm font-semibold mb-1" style={{ color: 'var(--ink)' }}>
          Leave Accrual Policy
        </h2>
        <p className="text-xs mb-4" style={{ color: 'var(--ink-muted)' }}>
          Configure monthly accrual rates, annual caps, and carry-forward limits per leave type.
        </p>

        <table className="w-full text-left text-xs">
          <thead>
            <tr
              className="border-b font-mono-tabular text-[11px] uppercase tracking-wider"
              style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
            >
              <th className="py-2 pr-3">Leave Type</th>
              <th className="py-2 px-3">Accrual (days / month)</th>
              <th className="py-2 px-3">Annual Cap (days)</th>
              <th className="py-2 pl-3">Carry Forward Limit (days)</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {accruals.map((row) => (
              <tr key={row.leaveType}>
                <td className="py-2.5 pr-3 font-medium" style={{ color: 'var(--ink)' }}>
                  {LEAVE_LABELS[row.leaveType]}
                </td>
                <td className="py-2.5 px-3">
                  <input
                    type="number"
                    min={0}
                    max={31}
                    step={0.25}
                    value={row.accrualDaysPerMonth}
                    onChange={(e) =>
                      updateAccrual(row.leaveType, 'accrualDaysPerMonth', Number(e.target.value))
                    }
                    className="w-28 rounded-lg border px-2.5 py-1.5 font-mono-tabular outline-none"
                    style={{
                      background: 'var(--canvas)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--ink)',
                    }}
                  />
                </td>
                <td className="py-2.5 px-3">
                  <input
                    type="number"
                    min={0}
                    max={365}
                    step={0.5}
                    value={row.annualCapDays}
                    onChange={(e) =>
                      updateAccrual(row.leaveType, 'annualCapDays', Number(e.target.value))
                    }
                    className="w-28 rounded-lg border px-2.5 py-1.5 font-mono-tabular outline-none"
                    style={{
                      background: 'var(--canvas)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--ink)',
                    }}
                  />
                </td>
                <td className="py-2.5 pl-3">
                  <input
                    type="number"
                    min={0}
                    max={365}
                    step={0.5}
                    value={row.carryForwardLimitDays}
                    onChange={(e) =>
                      updateAccrual(row.leaveType, 'carryForwardLimitDays', Number(e.target.value))
                    }
                    className="w-28 rounded-lg border px-2.5 py-1.5 font-mono-tabular outline-none"
                    style={{
                      background: 'var(--canvas)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--ink)',
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
