import { Building2, Cake, Mail, MapPin, Pencil, Phone, Trash2 } from 'lucide-react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { UserAvatar } from '@/components/ui/UserAvatar'
import {
  EMPLOYMENT_STATUS_LABELS,
  type EmployeeDirectoryItem,
} from '@/modules/people/domain'

interface EmployeeCardProps {
  employee: EmployeeDirectoryItem
  canEdit: boolean
  canDelete?: boolean
  onEdit: (employee: EmployeeDirectoryItem) => void
  onDelete?: (employee: EmployeeDirectoryItem) => void
}

export function EmployeeCard({
  employee,
  canEdit,
  canDelete = false,
  onEdit,
  onDelete,
}: EmployeeCardProps) {
  return (
    <div className="chrono-card flex flex-col justify-between gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <UserAvatar name={employee.name} size="md" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              {employee.name}
            </p>
            <p className="truncate text-xs" style={{ color: 'var(--ink-muted)' }}>
              {employee.jobTitle || employee.role}
            </p>
          </div>
        </div>
        {(canEdit || canDelete) && (
          <div className="flex items-center gap-1 shrink-0">
            {canEdit && (
              <button
                type="button"
                onClick={() => onEdit(employee)}
                className="rounded-lg border p-1.5 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
                aria-label={`Edit profile for ${employee.name}`}
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
            {canDelete && onDelete && (
              <button
                type="button"
                onClick={() => onDelete(employee)}
                className="rounded-lg border p-1.5 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                aria-label={`Deactivate ${employee.name}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {employee.departmentName && (
          <StatusBadge status="neutral" label={employee.departmentName} />
        )}
        <StatusBadge
          status={employee.employmentStatus}
          label={EMPLOYMENT_STATUS_LABELS[employee.employmentStatus]}
        />
        {employee.employeeCode && (
          <span
            className="font-mono-tabular rounded-full border px-2 py-0.5 text-[10px]"
            style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
          >
            {employee.employeeCode}
          </span>
        )}
      </div>

      <div
        className="space-y-1.5 border-t pt-3 text-xs"
        style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
      >
        <p className="flex items-center gap-2 truncate">
          <Mail className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{employee.email}</span>
        </p>
        {employee.phone && (
          <p className="flex items-center gap-2 truncate">
            <Phone className="h-3.5 w-3.5 shrink-0" />
            <span>{employee.phone}</span>
          </p>
        )}
        {employee.location && (
          <p className="flex items-center gap-2 truncate">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span>{employee.location}</span>
          </p>
        )}
        {employee.managerName && (
          <p className="flex items-center gap-2 truncate">
            <Building2 className="h-3.5 w-3.5 shrink-0" />
            <span>Reports to {employee.managerName}</span>
          </p>
        )}
        {employee.birthDate && (
          <p className="flex items-center gap-2 truncate">
            <Cake className="h-3.5 w-3.5 shrink-0" />
            <span className="font-mono-tabular">{employee.birthDate}</span>
          </p>
        )}
      </div>
    </div>
  )
}
