'use client'

import { useEffect, useState } from 'react'
import { Building2, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/ui/EmptyState'
import { FIELD_STYLE } from '@/components/ui/fieldStyles'
import { API_ROUTES } from '@/core/config/constants'
import type { DepartmentRecord } from '@/modules/people/domain'

export function OrgDepartmentsPanel() {
  const [departments, setDepartments] = useState<DepartmentRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [reloadTick, setReloadTick] = useState(0)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    let active = true
    fetch(API_ROUTES.HRMS_DEPARTMENTS)
      .then((res) => res.json())
      .then((data: { departments?: DepartmentRecord[]; error?: string }) => {
        if (!active) return
        if (data.error) {
          toast.error(data.error)
        } else {
          setDepartments(data.departments ?? [])
        }
        setLoading(false)
      })
      .catch(() => {
        if (!active) return
        toast.error('Unable to load departments.')
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadTick])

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
          leadUserId: null,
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
      setReloadTick((tick) => tick + 1)
    } catch {
      toast.error('Network error while creating department.')
    } finally {
      setCreating(false)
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
      setReloadTick((tick) => tick + 1)
    } catch {
      toast.error('Network error while deleting department.')
    }
  }

  return (
    <section className="chrono-card space-y-5">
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
            Create and manage departments used across the People Directory and reporting.
          </p>
        </div>
      </div>

      <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Department name (e.g. Engineering)"
          className="flex-1 rounded-lg border px-3 py-2 text-xs outline-none"
          style={FIELD_STYLE}
          required
        />
        <input
          type="text"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="Code (e.g. ENG)"
          className="sm:w-36 rounded-lg border px-3 py-2 text-xs outline-none"
          style={FIELD_STYLE}
        />
        <button
          type="submit"
          disabled={creating}
          className="chrono-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs cursor-pointer disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          {creating ? 'Adding...' : 'Add Department'}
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
          {departments.map((department) => (
            <div
              key={department.id}
              className="flex items-center justify-between py-3 text-xs"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="flex items-center gap-2.5">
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
              </div>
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
          ))}
        </div>
      )}
    </section>
  )
}
