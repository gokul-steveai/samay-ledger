'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import { FIELD_STYLE } from '@/components/ui/fieldStyles'
import { API_ROUTES } from '@/core/config/constants'
import {
  EMPLOYMENT_STATUS_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  type DepartmentRecord,
  type EmployeeDirectoryItem,
  type EmploymentStatus,
  type EmploymentType,
} from '@/modules/people/domain'

interface EmployeeProfileModalProps {
  employee: EmployeeDirectoryItem
  employees: EmployeeDirectoryItem[]
  departments: DepartmentRecord[]
  canManage: boolean
  onClose: () => void
  onSaved: () => void
}

export function EmployeeProfileModal({
  employee,
  employees,
  departments,
  canManage,
  onClose,
  onSaved,
}: EmployeeProfileModalProps) {
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    employeeCode: employee.employeeCode,
    jobTitle: employee.jobTitle,
    departmentId: employee.departmentId ?? '',
    managerUserId: employee.managerUserId ?? '',
    employmentType: employee.employmentType,
    employmentStatus: employee.employmentStatus,
    joinDate: employee.joinDate ?? '',
    birthDate: employee.birthDate ?? '',
    phone: employee.phone,
    location: employee.location,
  })

  const handleSubmit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    try {
      const res = await fetch(API_ROUTES.HRMS_PEOPLE, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: employee.userId,
          employeeCode: form.employeeCode.trim(),
          jobTitle: form.jobTitle.trim(),
          departmentId: form.departmentId || null,
          managerUserId: form.managerUserId || null,
          employmentType: form.employmentType,
          employmentStatus: form.employmentStatus,
          joinDate: form.joinDate || null,
          birthDate: form.birthDate || null,
          phone: form.phone.trim(),
          location: form.location.trim(),
        }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? 'Failed to save profile.')
        return
      }
      toast.success(`Updated profile for ${employee.name}`)
      onSaved()
    } catch {
      toast.error('Network error while saving profile.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Edit ${employee.name}`}
    >
      <div
        className="w-full max-w-lg rounded-2xl border p-6 space-y-4 max-h-[90vh] overflow-y-auto"
        style={{ background: 'var(--surface)', borderColor: 'var(--border-strong)' }}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Edit Profile: {employee.name}
            </h2>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              {employee.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 cursor-pointer"
            style={{ color: 'var(--ink-muted)' }}
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {canManage && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span style={{ color: 'var(--ink-muted)' }}>Employee Code</span>
                  <input
                    type="text"
                    value={form.employeeCode}
                    onChange={(event) => setForm({ ...form, employeeCode: event.target.value })}
                    placeholder="EMP-001"
                    className="w-full rounded-lg border px-3 py-2 text-xs"
                    style={FIELD_STYLE}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span style={{ color: 'var(--ink-muted)' }}>Job Title</span>
                  <input
                    type="text"
                    value={form.jobTitle}
                    onChange={(event) => setForm({ ...form, jobTitle: event.target.value })}
                    placeholder="Software Engineer"
                    className="w-full rounded-lg border px-3 py-2 text-xs"
                    style={FIELD_STYLE}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span style={{ color: 'var(--ink-muted)' }}>Department</span>
                  <select
                    value={form.departmentId}
                    onChange={(event) => setForm({ ...form, departmentId: event.target.value })}
                    className="w-full rounded-lg border px-3 py-2 text-xs"
                    style={FIELD_STYLE}
                  >
                    <option value="">Unassigned</option>
                    {departments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span style={{ color: 'var(--ink-muted)' }}>Reporting Manager</span>
                  <select
                    value={form.managerUserId}
                    onChange={(event) => setForm({ ...form, managerUserId: event.target.value })}
                    className="w-full rounded-lg border px-3 py-2 text-xs"
                    style={FIELD_STYLE}
                  >
                    <option value="">None</option>
                    {employees
                      .filter((candidate) => candidate.userId !== employee.userId)
                      .map((candidate) => (
                        <option key={candidate.userId} value={candidate.userId}>
                          {candidate.name}
                        </option>
                      ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span style={{ color: 'var(--ink-muted)' }}>Type</span>
                  <select
                    value={form.employmentType}
                    onChange={(event) =>
                      setForm({ ...form, employmentType: event.target.value as EmploymentType })
                    }
                    className="w-full rounded-lg border px-3 py-2 text-xs"
                    style={FIELD_STYLE}
                  >
                    {Object.entries(EMPLOYMENT_TYPE_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span style={{ color: 'var(--ink-muted)' }}>Status</span>
                  <select
                    value={form.employmentStatus}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        employmentStatus: event.target.value as EmploymentStatus,
                      })
                    }
                    className="w-full rounded-lg border px-3 py-2 text-xs"
                    style={FIELD_STYLE}
                  >
                    {Object.entries(EMPLOYMENT_STATUS_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span style={{ color: 'var(--ink-muted)' }}>Join Date</span>
                  <input
                    type="date"
                    value={form.joinDate}
                    onChange={(event) => setForm({ ...form, joinDate: event.target.value })}
                    className="w-full rounded-lg border px-3 py-2 text-xs"
                    style={FIELD_STYLE}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span style={{ color: 'var(--ink-muted)' }}>Birthday</span>
                  <input
                    type="date"
                    value={form.birthDate}
                    onChange={(event) => setForm({ ...form, birthDate: event.target.value })}
                    className="w-full rounded-lg border px-3 py-2 text-xs"
                    style={FIELD_STYLE}
                  />
                </label>
              </div>
            </>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span style={{ color: 'var(--ink-muted)' }}>Phone</span>
              <input
                type="text"
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
                placeholder="+91 98765 43210"
                className="w-full rounded-lg border px-3 py-2 text-xs"
                style={FIELD_STYLE}
              />
            </label>
            <label className="space-y-1 text-xs">
              <span style={{ color: 'var(--ink-muted)' }}>Location</span>
              <input
                type="text"
                value={form.location}
                onChange={(event) => setForm({ ...form, location: event.target.value })}
                placeholder="Bengaluru / Remote"
                className="w-full rounded-lg border px-3 py-2 text-xs"
                style={FIELD_STYLE}
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="chrono-btn-ghost px-3.5 py-2 text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="chrono-btn-primary px-4 py-2 text-xs cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
