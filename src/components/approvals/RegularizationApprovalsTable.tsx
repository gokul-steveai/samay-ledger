import { Check, X } from 'lucide-react'
import { EmptyState } from '@/components/ui/EmptyState'
import { StatusBadge } from '@/components/ui/StatusBadge'
import type { RegularizationItem } from '@/modules/approvals/domain'

export function RegularizationApprovalsTable({
  items,
  onReview,
}: {
  items: RegularizationItem[]
  onReview: (id: string, status: 'approved' | 'rejected') => void
}) {
  if (items.length === 0) {
    return (
      <EmptyState message="No regularization requests yet. Attendance correction requests submitted by employees appear here." />
    )
  }

  return (
    <div className="chrono-card overflow-x-auto p-0">
      <table className="w-full text-left text-xs">
        <thead>
          <tr
            className="border-b text-[11px] uppercase"
            style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
          >
            <th className="px-4 py-3 font-medium">Employee</th>
            <th className="px-4 py-3 font-medium">Date</th>
            <th className="px-4 py-3 font-medium">Requested Shift</th>
            <th className="px-4 py-3 font-medium">Reason</th>
            <th className="px-4 py-3 font-medium">Status</th>
            <th className="px-4 py-3 font-medium text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
          {items.map((row) => (
            <tr key={row.id} style={{ borderColor: 'var(--border)' }}>
              <td className="px-4 py-3 font-medium" style={{ color: 'var(--ink)' }}>
                {row.employeeName}
              </td>
              <td className="px-4 py-3 font-mono-tabular" style={{ color: 'var(--ink)' }}>
                {row.workDate}
              </td>
              <td className="px-4 py-3 font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
                {row.requestedCheckIn} to {row.requestedCheckOut}
              </td>
              <td className="px-4 py-3 max-w-[240px] truncate" style={{ color: 'var(--ink-muted)' }}>
                {row.reason}
              </td>
              <td className="px-4 py-3">
                <StatusBadge status={row.status} />
              </td>
              <td className="px-4 py-3 text-right">
                {row.status === 'pending' && (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onReview(row.id, 'approved')}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                      style={{ borderColor: 'var(--covered)', color: 'var(--covered)' }}
                    >
                      <Check className="h-3 w-3" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => onReview(row.id, 'rejected')}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                      style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                    >
                      <X className="h-3 w-3" />
                      Reject
                    </button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
