'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/ui/EmptyState'
import { API_ROUTES } from '@/core/config/constants'
import type { LeaveType } from '@/core/schemas/domain'

interface OrgLeaveRow {
  id: string
  userId: string
  employeeName: string
  employeeEmail: string
  startDate: string
  endDate: string
  type: LeaveType
  hoursCredited: number
  status: string
  note: string
}

interface OrgEmployeeBalances {
  userId: string
  name: string
  email: string
  balances: Record<string, number>
}

export function OrgLeavesPanel() {
  const [loading, setLoading] = useState(true)
  const [leaves, setLeaves] = useState<OrgLeaveRow[]>([])
  const [employees, setEmployees] = useState<OrgEmployeeBalances[]>([])
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([])
  const [applyToAll, setApplyToAll] = useState(false)
  const [leaveType, setLeaveType] = useState<'pto' | 'sick'>('pto')
  const [deltaDays, setDeltaDays] = useState('1')
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(API_ROUTES.ADMIN_LEAVES, { cache: 'no-store' })
      const json = (await res.json()) as {
        leaves?: OrgLeaveRow[]
        employees?: OrgEmployeeBalances[]
        error?: string
      }
      if (!res.ok) {
        toast.error(json.error ?? 'Unable to load organization leaves')
        return
      }
      setLeaves(json.leaves ?? [])
      const nextEmployees = json.employees ?? []
      setEmployees(nextEmployees)
      setSelectedUserIds((prev) =>
        prev.length > 0 ? prev : nextEmployees[0] ? [nextEmployees[0].userId] : [],
      )
    } catch {
      toast.error('Network error loading organization leaves')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    fetch(API_ROUTES.ADMIN_LEAVES, { cache: 'no-store' })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(
        ({
          ok,
          json,
        }: {
          ok: boolean
          json: {
            leaves?: OrgLeaveRow[]
            employees?: OrgEmployeeBalances[]
            error?: string
          }
        }) => {
          if (!active) return
          if (!ok) {
            toast.error(json.error ?? 'Unable to load organization leaves')
            return
          }
          setLeaves(json.leaves ?? [])
          const nextEmployees = json.employees ?? []
          setEmployees(nextEmployees)
          setSelectedUserIds((prev) =>
            prev.length > 0 ? prev : nextEmployees[0] ? [nextEmployees[0].userId] : [],
          )
        },
      )
      .catch(() => {
        if (active) toast.error('Network error loading organization leaves')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleReview = async (leaveId: string, status: 'approved' | 'rejected') => {
    try {
      const res = await fetch(API_ROUTES.ADMIN_LEAVES, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'review', leaveId, status }),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? 'Unable to update leave status')
        return
      }
      toast.success(`Leave marked as ${status}`)
      await loadData()
    } catch {
      toast.error('Network error updating leave status')
    }
  }

  const handleDelete = async (leaveId: string) => {
    try {
      const res = await fetch(
        `${API_ROUTES.ADMIN_LEAVES}?id=${encodeURIComponent(leaveId)}`,
        { method: 'DELETE' },
      )
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? 'Unable to delete leave entry')
        return
      }
      toast.success('Leave entry deleted')
      await loadData()
    } catch {
      toast.error('Network error deleting leave entry')
    }
  }

  const toggleEmployee = (userId: string) => {
    setApplyToAll(false)
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    )
  }

  const submitAdjustment = async (
    targetLeaveType: 'pto' | 'sick',
    delta: number,
    noteText: string,
  ) => {
    if (!applyToAll && selectedUserIds.length === 0) {
      toast.error('Select at least one employee or choose All Employees')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch(API_ROUTES.ADMIN_LEAVES, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'bulk_adjust_balance',
          applyToAll,
          userIds: applyToAll ? [] : selectedUserIds,
          leaveType: targetLeaveType,
          deltaDays: delta,
          reason: noteText,
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        updatedCount?: number
        error?: string
      }
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? 'Unable to adjust leave balance')
        return
      }
      toast.success(
        `Updated leave balance for ${json.updatedCount ?? 0} employee${json.updatedCount === 1 ? '' : 's'}`,
      )
      setReason('')
      await loadData()
    } catch {
      toast.error('Network error adjusting leave balance')
    } finally {
      setSubmitting(false)
    }
  }

  const handleQuickBonus = async () => {
    await submitAdjustment(
      'pto',
      1,
      reason.trim() || 'Bonus leave (worked on day off)',
    )
  }

  const handleAdjust = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const delta = Number(deltaDays)
    if (!Number.isFinite(delta) || delta === 0) {
      toast.error('Enter a non-zero day adjustment')
      return
    }
    await submitAdjustment(leaveType, delta, reason.trim())
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleAdjust} className="chrono-card space-y-3">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Adjust Employee Leave Balance
          </h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
            Credit or deduct days transactionally with an audit trail entry.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-mono-tabular uppercase" style={{ color: 'var(--ink-muted)' }}>
            {applyToAll
              ? `Target: All employees (${employees.length})`
              : `Selected: ${selectedUserIds.length} of ${employees.length}`}
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setApplyToAll(true)
                setSelectedUserIds(employees.map((employee) => employee.userId))
              }}
              className="chrono-btn-ghost px-2.5 py-1 text-[11px] cursor-pointer"
              style={{
                borderColor: applyToAll ? 'var(--accent)' : undefined,
                color: applyToAll ? 'var(--accent)' : undefined,
              }}
            >
              All Employees
            </button>
            <button
              type="button"
              onClick={() => {
                setApplyToAll(false)
                setSelectedUserIds([])
              }}
              className="chrono-btn-ghost px-2.5 py-1 text-[11px] cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {employees.map((employee) => {
            const checked = applyToAll || selectedUserIds.includes(employee.userId)
            return (
              <label
                key={employee.userId}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer"
                style={{
                  background: checked ? 'var(--accent-soft)' : 'var(--canvas)',
                  borderColor: checked ? 'var(--accent)' : 'var(--border)',
                  color: 'var(--ink)',
                }}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleEmployee(employee.userId)}
                />
                <span>{employee.name}</span>
              </label>
            )
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            value={leaveType}
            onChange={(event) => setLeaveType(event.target.value as 'pto' | 'sick')}
            className="rounded-lg border px-2.5 py-2 text-xs outline-none"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          >
            <option value="pto">PTO</option>
            <option value="sick">Sick</option>
          </select>

          <input
            type="number"
            step={0.5}
            value={deltaDays}
            onChange={(event) => setDeltaDays(event.target.value)}
            placeholder="+1 or -1"
            className="rounded-lg border px-2.5 py-2 text-xs font-mono-tabular outline-none"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          />

          <button
            type="button"
            disabled={submitting || (!applyToAll && selectedUserIds.length === 0)}
            onClick={() => void handleQuickBonus()}
            className="chrono-btn-ghost px-3 py-2 text-xs cursor-pointer disabled:opacity-50"
            title="Settle worked day off with +1 PTO day"
          >
            +1 Bonus Leave
          </button>
          <button
            type="submit"
            disabled={submitting || (!applyToAll && selectedUserIds.length === 0)}
            className="chrono-btn-primary px-3 py-2 text-xs cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Updating...' : 'Apply Adjustment'}
          </button>
        </div>

        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Optional audit note (e.g. Monthly accrual credit)"
          className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
          style={{
            background: 'var(--canvas)',
            borderColor: 'var(--border-strong)',
            color: 'var(--ink)',
          }}
        />
      </form>

      <div className="chrono-card overflow-x-auto">
        <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--ink)' }}>
          Organization Leave Entries
        </h2>
        {loading && leaves.length === 0 ? (
          <EmptyState message="Loading leave entries..." />
        ) : leaves.length === 0 ? (
          <EmptyState message="No employee leave entries recorded yet." />
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr
                className="border-b font-mono-tabular text-[11px] uppercase tracking-wider"
                style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
              >
                <th className="py-2 pr-3">Employee</th>
                <th className="py-2 px-3">Dates</th>
                <th className="py-2 px-3">Type</th>
                <th className="py-2 px-3 text-right">Hours</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {leaves.map((row) => (
                <tr key={row.id}>
                  <td className="py-2.5 pr-3">
                    <div className="font-medium" style={{ color: 'var(--ink)' }}>
                      {row.employeeName}
                    </div>
                    {row.note && (
                      <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                        {row.note}
                      </div>
                    )}
                  </td>
                  <td
                    className="py-2.5 px-3 font-mono-tabular"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {row.startDate === row.endDate
                      ? row.startDate
                      : `${row.startDate} to ${row.endDate}`}
                  </td>
                  <td className="py-2.5 px-3 uppercase" style={{ color: 'var(--ink)' }}>
                    {row.type.replace('_', ' ')}
                  </td>
                  <td
                    className="py-2.5 px-3 text-right font-mono-tabular"
                    style={{ color: 'var(--ink)' }}
                  >
                    {row.hoursCredited.toFixed(1)}h
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className="chrono-pill uppercase text-[10px]"
                      style={{
                        background:
                          row.status === 'approved'
                            ? 'var(--covered-soft)'
                            : row.status === 'rejected'
                              ? 'var(--warning-soft)'
                              : 'var(--accent-soft)',
                        color:
                          row.status === 'approved'
                            ? 'var(--covered)'
                            : row.status === 'rejected'
                              ? 'var(--warning)'
                              : 'var(--accent)',
                      }}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="py-2.5 pl-3">
                    <div className="flex items-center justify-end gap-1.5">
                      {row.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => void handleReview(row.id, 'approved')}
                          className="chrono-btn-ghost inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                          title="Approve leave"
                        >
                          <Check className="h-3 w-3" /> Approve
                        </button>
                      )}
                      {row.status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => void handleReview(row.id, 'rejected')}
                          className="chrono-btn-ghost inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                          title="Reject leave and refund balance"
                        >
                          <X className="h-3 w-3" /> Reject
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDelete(row.id)}
                        className="chrono-btn-ghost p-1 cursor-pointer"
                        title="Delete leave entry"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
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
