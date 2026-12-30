'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Building2, Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/ui/EmptyState'
import { FIELD_STYLE } from '@/components/ui/fieldStyles'
import { API_ROUTES, ROUTES } from '@/core/config/constants'
import type { DepartmentRecord, EmployeeDirectoryItem } from '@/modules/people/domain'

export function OrgDepartmentsPanel() {
  const [departments, setDepartments] = useState<DepartmentRecord[]>([])
  const [employees, setEmployees] = useState<EmployeeDirectoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [reloadTick, setReloadTick] = useState(0)

  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [leadUserId, setLeadUserId] = useState('')
  const [creating, setCreating] = useState(false)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editCode, setEditCode] = useState('')
  const [editLeadUserId, setEditLeadUserId] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  useEffect(() => {
    let active = true
    fetch(API_ROUTES.HRMS_PEOPLE)
      .then((res) => res.json())
      .then(
        (data: {
          departments?: DepartmentRecord[]
          employees?: EmployeeDirectoryItem[]
          error?: string
        }) => {
          if (!active) return
          if (data.error) {
            toast.error(data.error)
          } else {
            setDepartments(data.departments ?? [])
            setEmployees(data.employees ?? [])
          }
          setLoading(false)
        },
      )
      .catch(() => {
        if (!active) return
        toast.error('Unable to load departments.')
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadTick])

  const employeeNameMap = new Map(employees.map((employee) => [employee.userId, employee.name]))

  const handleCreate = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!name.trim()) return
    setCreating(true)
    try {
      const res = await fetch(API_ROUTES.HRMS_DEPARTMENTS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          code: code.trim(),
          leadUserId: leadUserId || null,
        }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? 'Failed to create department.')
        return
      }
      toast.success(`Created department ${name.trim()}`)
      setName('')
      setCode('')
      setLeadUserId('')
      setReloadTick((tick) => tick + 1)
    } catch {
      toast.error('Network error while creating department.')
    } finally {
      setCreating(false)
    }
  }

  const startEdit = (department: DepartmentRecord) => {
    setEditingId(department.id)
    setEditName(department.name)
    setEditCode(department.code)
    setEditLeadUserId(department.leadUserId ?? '')
  }

  const handleSaveEdit = async (departmentId: string) => {
    if (!editName.trim()) {
      toast.error('Department name is required.')
      return
    }
    setSavingEdit(true)
    try {
      const res = await fetch(API_ROUTES.HRMS_DEPARTMENTS, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: departmentId,
          name: editName.trim(),
          code: editCode.trim(),
          leadUserId: editLeadUserId || null,
        }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? 'Failed to update department.')
        return
      }
      toast.success(`Updated department ${editName.trim()}`)
      setEditingId(null)
      setReloadTick((tick) => tick + 1)
    } catch {
      toast.error('Network error while updating department.')
    } finally {
      setSavingEdit(false)
    }
  }

  const handleDelete = async (department: DepartmentRecord) => {
    try {
      const res = await fetch(
        `${API_ROUTES.HRMS_DEPARTMENTS}?id=${encodeURIComponent(department.id)}`,
        { method: 'DELETE' },
      )
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? 'Unable to delete department.')
        return
      }
      toast.success(`Removed ${department.name}`)
      if (editingId === department.id) setEditingId(null)
      setReloadTick((tick) => tick + 1)
    } catch {
      toast.error('Network error while deleting department.')
    }
  }

  return (
    <section className="chrono-card space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className="grid h-8 w-8 place-items-center rounded-lg"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Building2 className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Organization Departments
            </h2>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              Create, rename, assign leads, or remove departments. To move an employee between
              departments, edit their profile in{' '}
              <Link href={ROUTES.PEOPLE} style={{ color: 'var(--accent)' }} className="underline">
                Directory
              </Link>
              .
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Department name (e.g. Engineering)"
          className="sm:col-span-5 rounded-lg border px-3 py-2 text-xs outline-none"
          style={FIELD_STYLE}
          required
        />
        <input
          type="text"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="Code (e.g. ENG)"
          className="sm:col-span-2 rounded-lg border px-3 py-2 text-xs outline-none"
          style={FIELD_STYLE}
        />
        <select
          value={leadUserId}
          onChange={(event) => setLeadUserId(event.target.value)}
          className="sm:col-span-3 rounded-lg border px-3 py-2 text-xs outline-none"
          style={FIELD_STYLE}
          aria-label="Department lead"
        >
          <option value="">No lead assigned</option>
          {employees.map((employee) => (
            <option key={employee.userId} value={employee.userId}>
              {employee.name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={creating}
          className="sm:col-span-2 chrono-btn-primary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs cursor-pointer disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          {creating ? 'Adding...' : 'Add'}
        </button>
      </form>

      {loading ? (
        <p className="font-mono-tabular text-xs" style={{ color: 'var(--ink-muted)' }}>
          Loading departments...
        </p>
      ) : departments.length === 0 ? (
        <EmptyState message="No departments configured yet. Add your first department above." />
      ) : (
        <div className="divide-y border-t" style={{ borderColor: 'var(--border)' }}>
          {departments.map((department) => {
            const isEditing = editingId === department.id
            const leadName = department.leadUserId
              ? (employeeNameMap.get(department.leadUserId) ?? null)
              : null

            if (isEditing) {
              return (
                <div
                  key={department.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 py-3 items-center"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <input
                    type="text"
                    value={editName}
                    onChange={(event) => setEditName(event.target.value)}
                    className="sm:col-span-4 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                    style={FIELD_STYLE}
                    aria-label="Edit department name"
                  />
                  <input
                    type="text"
                    value={editCode}
                    onChange={(event) => setEditCode(event.target.value)}
                    className="sm:col-span-2 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                    style={FIELD_STYLE}
                    aria-label="Edit department code"
                  />
                  <select
                    value={editLeadUserId}
                    onChange={(event) => setEditLeadUserId(event.target.value)}
                    className="sm:col-span-4 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                    style={FIELD_STYLE}
                    aria-label="Edit department lead"
                  >
                    <option value="">No lead assigned</option>
                    {employees.map((employee) => (
                      <option key={employee.userId} value={employee.userId}>
                        {employee.name}
                      </option>
                    ))}
                  </select>
                  <div className="sm:col-span-2 flex items-center justify-end gap-1">
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => void handleSaveEdit(department.id)}
                      className="rounded-lg border p-1.5 cursor-pointer disabled:opacity-50"
                      style={{ borderColor: 'var(--covered)', color: 'var(--covered)' }}
                      aria-label={`Save changes for ${department.name}`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-lg border p-1.5 cursor-pointer"
                      style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
                      aria-label="Cancel editing department"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )
            }

            return (
              <div
                key={department.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-medium" style={{ color: 'var(--ink)' }}>
                    {department.name}
                  </span>
                  {department.code && (
                    <span
                      className="font-mono-tabular rounded border px-1.5 py-0.5 text-[10px]"
                      style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
                    >
                      {department.code}
                    </span>
                  )}
                  <span style={{ color: 'var(--ink-muted)' }}>
                    {department.memberCount} {department.memberCount === 1 ? 'member' : 'members'}
                  </span>
                  {leadName && (
                    <span style={{ color: 'var(--ink-muted)' }}>Lead: {leadName}</span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(department)}
                    className="rounded-lg p-1.5 cursor-pointer"
                    style={{ color: 'var(--ink-muted)' }}
                    aria-label={`Edit department ${department.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(department)}
                    className="rounded-lg p-1.5 cursor-pointer"
                    style={{ color: 'var(--danger)' }}
                    aria-label={`Delete department ${department.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
