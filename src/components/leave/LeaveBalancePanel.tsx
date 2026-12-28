'use client'

import { useState } from 'react'
import { History, Minus, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/ui/EmptyState'
import { MetricCard } from '@/components/ui/MetricCard'
import type { LeaveType } from '@/core/schemas/domain'
import { useAuthStore } from '@/stores/useAuthStore'
import { useChronoStore } from '@/stores/useChronoStore'

export function LeaveBalancePanel() {
  const balances = useChronoStore((s) => s.leaveBalances)
  const auditLogs = useChronoStore((s) => s.leaveAuditLogs)
  const adjustLeaveBalance = useChronoStore((s) => s.adjustLeaveBalance)
  const canWrite = useAuthStore((s) => s.can('leave:write'))

  const [leaveType, setLeaveType] = useState<LeaveType>('pto')
  const [amount, setAmount] = useState('1')
  const [reason, setReason] = useState('')

  const handleAdjust = (sign: 1 | -1) => {
    const days = Math.abs(Number(amount) || 0)
    if (days <= 0) {
      toast.error('Enter a valid number of days.')
      return
    }
    const res = adjustLeaveBalance(
      leaveType,
      sign * days,
      reason.trim() || (sign > 0 ? 'Manual credit' : 'Manual deduction'),
    )
    if (!res.ok) {
      toast.error(res.error ?? 'Adjustment failed')
      return
    }
    setReason('')
    toast.success(`${sign > 0 ? 'Added' : 'Removed'} ${days}d ${leaveType.replace('_', ' ')}`)
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard label="PTO Balance" value={`${balances.pto}d`} color="var(--accent)" />
        <MetricCard label="Sick Balance" value={`${balances.sick}d`} color="var(--covered)" />
        <MetricCard label="Half Day Balance" value={`${balances.half_day}d`} color="var(--warning)" />
      </div>

      {canWrite && (
        <div className="chrono-card space-y-3">
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Manage Balance
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value as LeaveType)}
              className="sm:col-span-3 rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ background: 'var(--canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
            >
              <option value="pto">PTO</option>
              <option value="sick">Sick</option>
              <option value="half_day">Half day</option>
            </select>
            <input
              type="number"
              min={0.5}
              step={0.5}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Days"
              className="sm:col-span-2 rounded-lg border px-3 py-2 font-mono-tabular text-xs outline-none"
              style={{ background: 'var(--canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
            />
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason (e.g. Monthly accrual, correction)"
              className="sm:col-span-4 rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ background: 'var(--canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
            />
            <div className="sm:col-span-3 flex gap-2">
              <button
                type="button"
                onClick={() => handleAdjust(1)}
                className="chrono-btn-primary flex-1 inline-flex items-center justify-center gap-1 py-2 text-xs cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
              <button
                type="button"
                onClick={() => handleAdjust(-1)}
                className="chrono-btn-ghost flex-1 inline-flex items-center justify-center gap-1 py-2 text-xs cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" /> Remove
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="chrono-card">
        <h2 className="text-sm font-semibold mb-3 flex items-center gap-2" style={{ color: 'var(--ink)' }}>
          <History className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          Balance Audit Log
        </h2>
        {auditLogs.length === 0 ? (
          <EmptyState message="No balance transactions recorded yet." />
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {auditLogs.slice(0, 15).map((log) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="chrono-pill uppercase text-[10px]"
                      style={{
                        background: log.deltaDays >= 0 ? 'var(--covered-soft)' : 'var(--warning-soft)',
                        color: log.deltaDays >= 0 ? 'var(--covered)' : 'var(--warning)',
                      }}
                    >
                      {log.action}
                    </span>
                    <span className="font-medium capitalize" style={{ color: 'var(--ink)' }}>
                      {log.leaveType.replace('_', ' ')}
                    </span>
                    <span className="truncate" style={{ color: 'var(--ink-muted)' }}>
                      {log.reason}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-3 font-mono-tabular shrink-0">
                  <span style={{ color: log.deltaDays >= 0 ? 'var(--covered)' : 'var(--warning)' }}>
                    {log.deltaDays > 0 ? '+' : ''}
                    {log.deltaDays}d
                  </span>
                  <span style={{ color: 'var(--ink-muted)' }}>
                    {log.balanceBefore}d {'->'} {log.balanceAfter}d
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
