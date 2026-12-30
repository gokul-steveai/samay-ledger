import { Check, X } from 'lucide-react'
import { EmptyState } from '@/components/ui/EmptyState'
import { StatusBadge } from '@/components/ui/StatusBadge'

export interface OrgLeaveApprovalRow {
  id: string
  employeeName: string
  employeeEmail: string
  startDate: string
  endDate: string
  type: string
  hoursCredited: number
  status: string
  note: string
}

export function LeaveApprovalsTable({
  leaves,
  onReview,
}: {
  leaves: OrgLeaveApprovalRow[]
  onReview: (leaveId: string, status: 'approved' | 'rejected') => void
}) {
  if (leaves.length === 0) {
    return (
      <EmptyState message="No leave requests yet. Employee leave requests will appear here for review." />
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
            <th className="px-4 py-3 font-medium">Dates</th>
            <th className="px-4 py-3 font-medium">Type</th>
            <th className="px-4 py-3 font-medium">Status</th>
            <th className="px-4 py-3 font-medium text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
          {leaves.map((row) => (
            <tr key={row.id} style={{ borderColor: 'var(--border)' }}>
              <td className="px-4 py-3">
                <p className="font-medium" style={{ color: 'var(--ink)' }}>
                  {row.employeeName}
                </p>
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {row.note || row.employeeEmail}
                </p>
              </td>
              <td className="px-4 py-3 font-mono-tabular" style={{ color: 'var(--ink)' }}>
                {row.startDate === row.endDate
                  ? row.startDate
                  : `${row.startDate} to ${row.endDate}`}
              </td>
              <td className="px-4 py-3 uppercase" style={{ color: 'var(--ink-muted)' }}>
                {row.type.replace('_', ' ')}
              </td>
              <td className="px-4 py-3">
                <StatusBadge status={row.status} />
              </td>
              <td className="px-4 py-3 text-right">
                <div className="inline-flex items-center gap-1.5">
                  {row.status !== 'approved' && (
                    <button
                      type="button"
                      onClick={() => onReview(row.id, 'approved')}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                      style={{ borderColor: 'var(--covered)', color: 'var(--covered)' }}
                    >
                      <Check className="h-3 w-3" />
                      Approve
                    </button>
                  )}
                  {row.status !== 'rejected' && (
                    <button
                      type="button"
                      onClick={() => onReview(row.id, 'rejected')}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                      style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                    >
                      <X className="h-3 w-3" />
                      Reject
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
