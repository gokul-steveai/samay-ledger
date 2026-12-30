'use client'

import { useEffect, useState } from 'react'
import { CalendarDays, Play, Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/ui/EmptyState'
import { API_ROUTES } from '@/core/config/constants'
import {
  ACCRUAL_FREQUENCY_LABELS,
  type AccruableLeaveType,
  type AccrualFrequency,
} from '@/core/utils/leaveBalance'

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
  leaveType: AccruableLeaveType
  accrualFrequency: AccrualFrequency
  accrualDaysPerMonth: number
  annualCapDays: number
  carryForwardLimitDays: number
  lastAccruedAt?: number | null
}

interface HolidayRow {
  id: string
  holidayDate: string
  name: string
}

const DAY_FIELDS: Array<{
  key: keyof Pick<
    WorkPolicy,
    'monHours' | 'tueHours' | 'wedHours' | 'thuHours' | 'friHours' | 'satHours' | 'sunHours'
  >
  label: string
}> = [
  { key: 'monHours', label: 'Mon' },
  { key: 'tueHours', label: 'Tue' },
  { key: 'wedHours', label: 'Wed' },
  { key: 'thuHours', label: 'Thu' },
  { key: 'friHours', label: 'Fri' },
  { key: 'satHours', label: 'Sat' },
  { key: 'sunHours', label: 'Sun' },
]

const LEAVE_LABELS: Record<AccruableLeaveType, string> = {
  pto: 'Paid Time Off (PTO)',
  sick: 'Sick Leave',
}

const FREQUENCIES: AccrualFrequency[] = ['monthly', 'quarterly', 'half_yearly', 'annual']

const DEFAULT_POLICIES: LeaveAccrualPolicy[] = [
  {
    leaveType: 'pto',
    accrualFrequency: 'monthly',
    accrualDaysPerMonth: 1.5,
    annualCapDays: 18,
    carryForwardLimitDays: 5,
  },
  {
    leaveType: 'sick',
    accrualFrequency: 'monthly',
    accrualDaysPerMonth: 1,
    annualCapDays: 12,
    carryForwardLimitDays: 0,
  },
]

export function OrgPoliciesPanel() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [runningCron, setRunningCron] = useState(false)
  const [orgName, setOrgName] = useState('')
  const [workPolicy, setWorkPolicy] = useState<WorkPolicy | null>(null)
  const [accruals, setAccruals] = useState<LeaveAccrualPolicy[]>(DEFAULT_POLICIES)

  const [holidays, setHolidays] = useState<HolidayRow[]>([])
  const [holidayDate, setHolidayDate] = useState('')
  const [holidayName, setHolidayName] = useState('')
  const [addingHoliday, setAddingHoliday] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([
      fetch(API_ROUTES.ADMIN_POLICIES, { cache: 'no-store' }).then((res) => res.json()),
      fetch(API_ROUTES.ADMIN_HOLIDAYS, { cache: 'no-store' }).then((res) => res.json()),
    ])
      .then(([policyJson, holidayJson]) => {
        if (!active) return
        if (policyJson.error) {
          toast.error(policyJson.error)
          return
        }
        setOrgName(policyJson.organization?.name ?? '')
        if (policyJson.workPolicy) setWorkPolicy(policyJson.workPolicy)
        if (Array.isArray(policyJson.leaveAccrualPolicies) && policyJson.leaveAccrualPolicies.length > 0) {
          const policyMap = new Map<string, LeaveAccrualPolicy>(
            policyJson.leaveAccrualPolicies.map((policy: LeaveAccrualPolicy) => [
              policy.leaveType,
              policy,
            ]),
          )
          setAccruals(
            DEFAULT_POLICIES.map((base) => policyMap.get(base.leaveType) ?? base),
          )
        }
        if (Array.isArray(holidayJson.holidays)) {
          setHolidays(holidayJson.holidays)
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

  const handleRunAccrual = async () => {
    setRunningCron(true)
    try {
      const res = await fetch(API_ROUTES.CRON_LEAVE_ACCRUAL, { method: 'POST' })
      const json = (await res.json()) as {
        ok?: boolean
        policiesProcessed?: number
        creditsApplied?: number
        error?: string
      }
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? 'Failed to run leave accrual')
        return
      }
      toast.success(
        `Accrual complete: ${json.policiesProcessed ?? 0} policies processed, ${json.creditsApplied ?? 0} employee credits applied`,
      )
    } catch {
      toast.error('Network error running accrual')
    } finally {
      setRunningCron(false)
    }
  }

  const handleAddHoliday = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!holidayDate || !holidayName.trim()) return
    setAddingHoliday(true)
    try {
      const res = await fetch(API_ROUTES.ADMIN_HOLIDAYS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ holidayDate, name: holidayName.trim() }),
      })
      const json = (await res.json()) as { holiday?: HolidayRow; error?: string }
      if (!res.ok || !json.holiday) {
        toast.error(json.error ?? 'Unable to add holiday')
        return
      }
      setHolidays((prev) =>
        [...prev, json.holiday!].sort((left, right) =>
          left.holidayDate.localeCompare(right.holidayDate),
        ),
      )
      setHolidayDate('')
      setHolidayName('')
      toast.success('Public holiday added for the organization')
    } catch {
      toast.error('Network error adding holiday')
    } finally {
      setAddingHoliday(false)
    }
  }

  const handleRemoveHoliday = async (id: string) => {
    try {
      const res = await fetch(
        `${API_ROUTES.ADMIN_HOLIDAYS}?id=${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      )
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? 'Unable to remove holiday')
        return
      }
      setHolidays((prev) => prev.filter((item) => item.id !== id))
      toast.success('Holiday removed')
    } catch {
      toast.error('Network error removing holiday')
    }
  }

  if (loading || !workPolicy) {
    return (
      <div className="chrono-card">
        <EmptyState message="Loading organization policies..." />
      </div>
    )
  }

  const updateAccrual = <Key extends keyof LeaveAccrualPolicy>(
    leaveType: AccruableLeaveType,
    field: Key,
    value: LeaveAccrualPolicy[Key],
  ) => {
    setAccruals((prev) =>
      prev.map((row) => (row.leaveType === leaveType ? { ...row, [field]: value } : row)),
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
              onChange={(event) => setOrgName(event.target.value)}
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
              onChange={(event) =>
                setWorkPolicy((prev) =>
                  prev ? { ...prev, timezone: event.target.value } : prev,
                )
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
              onChange={(event) =>
                setWorkPolicy((prev) =>
                  prev
                    ? { ...prev, weekStartsOn: Number(event.target.value) === 0 ? 0 : 1 }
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
          {DAY_FIELDS.map((dayField) => (
            <label key={dayField.key} className="block">
              <span
                className="text-[11px] font-mono-tabular uppercase block mb-1"
                style={{ color: 'var(--ink-muted)' }}
              >
                {dayField.label} (hrs)
              </span>
              <input
                type="number"
                min={0}
                max={24}
                step={0.5}
                value={workPolicy[dayField.key]}
                onChange={(event) =>
                  setWorkPolicy((prev) =>
                    prev
                      ? {
                          ...prev,
                          [dayField.key]: Math.max(0, Math.min(24, Number(event.target.value))),
                        }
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

      {/* Scheduled Leave Accrual Policy (PTO & Sick only) */}
      <div className="chrono-card overflow-x-auto space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Leave Accrual Policy
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              Half-day requests deduct 0.5 days from PTO. Public holidays are org-wide days off below.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={runningCron}
              onClick={() => void handleRunAccrual()}
              className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {runningCron ? 'Running...' : 'Run Accrual Cron'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="chrono-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs cursor-pointer disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Leave Policy'}
            </button>
          </div>
        </div>

        <table className="w-full text-left text-xs">
          <thead>
            <tr
              className="border-b font-mono-tabular text-[11px] uppercase tracking-wider"
              style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
            >
              <th className="py-2 pr-3">Leave Type</th>
              <th className="py-2 px-3">Schedule</th>
              <th className="py-2 px-3">Days / Cycle</th>
              <th className="py-2 px-3">Annual Cap</th>
              <th className="py-2 pl-3">Carry Forward</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {accruals.map((row) => (
              <tr key={row.leaveType}>
                <td className="py-2.5 pr-3 font-medium" style={{ color: 'var(--ink)' }}>
                  {LEAVE_LABELS[row.leaveType]}
                </td>
                <td className="py-2.5 px-3">
                  <select
                    value={row.accrualFrequency}
                    onChange={(event) =>
                      updateAccrual(
                        row.leaveType,
                        'accrualFrequency',
                        event.target.value as AccrualFrequency,
                      )
                    }
                    className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                    style={{
                      background: 'var(--canvas)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--ink)',
                    }}
                  >
                    {FREQUENCIES.map((freq) => (
                      <option key={freq} value={freq}>
                        {ACCRUAL_FREQUENCY_LABELS[freq]}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-2.5 px-3">
                  <input
                    type="number"
                    min={0}
                    max={365}
                    step={0.25}
                    value={row.accrualDaysPerMonth}
                    onChange={(event) =>
                      updateAccrual(
                        row.leaveType,
                        'accrualDaysPerMonth',
                        Number(event.target.value) || 0,
                      )
                    }
                    className="w-24 rounded-lg border px-2.5 py-1.5 font-mono-tabular outline-none"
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
                    onChange={(event) =>
                      updateAccrual(
                        row.leaveType,
                        'annualCapDays',
                        Number(event.target.value) || 0,
                      )
                    }
                    className="w-24 rounded-lg border px-2.5 py-1.5 font-mono-tabular outline-none"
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
                    onChange={(event) =>
                      updateAccrual(
                        row.leaveType,
                        'carryForwardLimitDays',
                        Number(event.target.value) || 0,
                      )
                    }
                    className="w-24 rounded-lg border px-2.5 py-1.5 font-mono-tabular outline-none"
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

      {/* Organization Public Holidays (Org-wide Days Off) */}
      <div className="chrono-card space-y-4">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          <div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Organization Public Holidays (Days Off)
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              Applies to everyone in the organization. If someone works on a holiday, settle +1 bonus leave in the Leaves tab.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddHoliday} className="flex flex-wrap gap-2">
          <input
            type="date"
            required
            value={holidayDate}
            onChange={(event) => setHolidayDate(event.target.value)}
            className="rounded-lg border px-3 py-2 text-xs font-mono-tabular outline-none"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          />
          <input
            type="text"
            required
            minLength={2}
            value={holidayName}
            onChange={(event) => setHolidayName(event.target.value)}
            placeholder="Holiday name (e.g. Republic Day)"
            className="flex-1 min-w-[200px] rounded-lg border px-3 py-2 text-xs outline-none"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          />
          <button
            type="submit"
            disabled={addingHoliday}
            className="chrono-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {addingHoliday ? 'Adding...' : 'Add Day Off'}
          </button>
        </form>

        {holidays.length === 0 ? (
          <EmptyState message="No public holidays configured yet." />
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {holidays.map((holiday) => (
              <div
                key={holiday.id}
                className="flex items-center justify-between gap-3 py-2.5 text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono-tabular font-medium" style={{ color: 'var(--accent)' }}>
                    {holiday.holidayDate}
                  </span>
                  <span style={{ color: 'var(--ink)' }}>{holiday.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemoveHoliday(holiday.id)}
                  className="chrono-btn-ghost p-1 cursor-pointer"
                  aria-label={`Remove ${holiday.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
