'use client'

import { History } from 'lucide-react'
import { EmptyState } from '@/components/ui/EmptyState'
import { MetricCard } from '@/components/ui/MetricCard'
import { useAuthStore } from '@/stores/useAuthStore'
import { useChronoStore } from '@/stores/useChronoStore'

export function LeaveBalancePanel() {
  const balances = useChronoStore((s) => s.leaveBalances)
  const auditLogs = useChronoStore((s) => s.leaveAuditLogs)
  const canViewAuditLogs = useAuthStore((state) => state.can('members:manage'))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <MetricCard
          label="PTO Balance"
          value={`${balances.pto}d`}
          sub="Half-day leave deducts 0.5d from PTO"
          color="var(--accent)"
        />
        <MetricCard
          label="Sick Balance"
          value={`${balances.sick}d`}
          sub="Balances are managed by your Admin"
          color="var(--covered)"
        />
      </div>

      {canViewAuditLogs && (
        <div className="chrono-card">
        <h2
          className="text-sm font-semibold mb-3 flex items-center gap-2"
          style={{ color: 'var(--ink)' }}
        >
          <History className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          Balance Audit Log
        </h2>
        {auditLogs.length === 0 ? (
          <EmptyState message="No balance transactions recorded yet." />
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {auditLogs.slice(0, 15).map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="chrono-pill uppercase text-[10px]"
                      style={{
                        background:
                          log.deltaDays >= 0
                            ? 'var(--covered-soft)'
                            : 'var(--warning-soft)',
                        color:
                          log.deltaDays >= 0
                            ? 'var(--covered)'
                            : 'var(--warning)',
                      }}
                    >
                      {log.action}
                    </span>
                    <span
                      className="font-medium capitalize"
                      style={{ color: 'var(--ink)' }}
                    >
                      {log.leaveType.replace('_', ' ')}
                    </span>
                    <span
                      className="truncate"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      {log.reason}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-3 font-mono-tabular shrink-0">
                  <span
                    style={{
                      color:
                        log.deltaDays >= 0
                          ? 'var(--covered)'
                          : 'var(--warning)',
                    }}
                  >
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
      )}
    </div>
  )
}
