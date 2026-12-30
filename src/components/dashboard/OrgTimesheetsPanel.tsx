'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/ui/EmptyState'
import { API_ROUTES } from '@/core/config/constants'
import { formatDuration, getTodayKey } from '@/core/utils/date'

interface EmployeeOption {
  id: string
  name: string
  email: string
}

interface AdminSessionRow {
  id: string
  userId: string
  employeeName: string
  employeeEmail: string
  workDate: string
  durationMinutes: number
  title: string
  category: string
  source: string
  billable: boolean
  notes: string
}

export function OrgTimesheetsPanel() {
  const [loading, setLoading] = useState(true)
  const [employees, setEmployees] = useState<EmployeeOption[]>([])
  const [sessions, setSessions] = useState<AdminSessionRow[]>([])
  const [filterUserId, setFilterUserId] = useState('')

  const [newUserId, setNewUserId] = useState('')
  const [newDate, setNewDate] = useState(() => getTodayKey())
  const [newMinutes, setNewMinutes] = useState('60')
  const [newTitle, setNewTitle] = useState('')
  const [newCategory, setNewCategory] = useState('Engineering')
  const [newBillable, setNewBillable] = useState(false)
  const [creating, setCreating] = useState(false)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editMinutes, setEditMinutes] = useState('')
  const [editBillable, setEditBillable] = useState(false)

  const loadData = useCallback(async (uid: string) => {
    setLoading(true)
    try {
      const qs = uid ? `?userId=${encodeURIComponent(uid)}` : ''
      const res = await fetch(`${API_ROUTES.ADMIN_TIMESHEETS}${qs}`, {
        cache: 'no-store',
      })
      const json = (await res.json()) as {
        employees?: EmployeeOption[]
        sessions?: AdminSessionRow[]
        error?: string
      }
      if (!res.ok) {
        toast.error(json.error ?? 'Unable to load timesheets')
        return
      }
      const nextEmployees = json.employees ?? []
      setEmployees(nextEmployees)
      if (!newUserId && nextEmployees[0]) setNewUserId(nextEmployees[0].id)
      setSessions(json.sessions ?? [])
    } catch {
      toast.error('Network error loading timesheets')
    } finally {
      setLoading(false)
    }
  }, [newUserId])

  useEffect(() => {
    let active = true
    const qs = filterUserId ? `?userId=${encodeURIComponent(filterUserId)}` : ''
    fetch(`${API_ROUTES.ADMIN_TIMESHEETS}${qs}`, { cache: 'no-store' })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(
        ({
          ok,
          json,
        }: {
          ok: boolean
          json: {
            employees?: EmployeeOption[]
            sessions?: AdminSessionRow[]
            error?: string
          }
        }) => {
          if (!active) return
          if (!ok) {
            toast.error(json.error ?? 'Unable to load timesheets')
            return
          }
          const nextEmployees = json.employees ?? []
          setEmployees(nextEmployees)
          setNewUserId((prev) => prev || nextEmployees[0]?.id || '')
          setSessions(json.sessions ?? [])
        },
      )
      .catch(() => {
        if (active) toast.error('Network error loading timesheets')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [filterUserId])

  const handleCreate = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!newUserId || !newTitle.trim()) return
    setCreating(true)
    try {
      const res = await fetch(API_ROUTES.ADMIN_TIMESHEETS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: newUserId,
          workDate: newDate,
          durationMinutes: Math.max(1, Number(newMinutes) || 60),
          title: newTitle.trim(),
          category: newCategory.trim() || 'Engineering',
          billable: newBillable,
        }),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? 'Unable to add timesheet entry')
        return
      }
      toast.success('Timesheet entry added')
      setNewTitle('')
      setNewMinutes('60')
      await loadData(filterUserId)
    } catch {
      toast.error('Network error adding timesheet entry')
    } finally {
      setCreating(false)
    }
  }

  const startEdit = (row: AdminSessionRow) => {
    setEditingId(row.id)
    setEditTitle(row.title)
    setEditMinutes(String(row.durationMinutes))
    setEditBillable(row.billable)
  }

  const saveEdit = async (id: string) => {
    try {
      const res = await fetch(API_ROUTES.ADMIN_TIMESHEETS, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          title: editTitle.trim(),
          durationMinutes: Math.max(0, Number(editMinutes) || 0),
          billable: editBillable,
        }),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? 'Unable to update entry')
        return
      }
      toast.success('Timesheet entry updated')
      setEditingId(null)
      await loadData(filterUserId)
    } catch {
      toast.error('Network error updating entry')
    }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(
        `${API_ROUTES.ADMIN_TIMESHEETS}?id=${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      )
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error ?? 'Unable to delete entry')
        return
      }
      toast.success('Timesheet entry deleted')
      await loadData(filterUserId)
    } catch {
      toast.error('Network error deleting entry')
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleCreate} className="chrono-card space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Add Employee Timesheet Entry
          </h2>
          <select
            value={filterUserId}
            onChange={(e) => setFilterUserId(e.target.value)}
            className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          >
            <option value="">All employees</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                Filter: {emp.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <select
            value={newUserId}
            onChange={(e) => setNewUserId(e.target.value)}
            className="rounded-lg border px-2.5 py-2 text-xs outline-none"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          >
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            required
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            className="rounded-lg border px-2.5 py-2 text-xs font-mono-tabular outline-none"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          />
          <input
            type="number"
            min={1}
            max={1440}
            value={newMinutes}
            onChange={(e) => setNewMinutes(e.target.value)}
            placeholder="Minutes"
            className="rounded-lg border px-2.5 py-2 text-xs font-mono-tabular outline-none"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          />
          <input
            type="text"
            required
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Session title"
            className="rounded-lg border px-3 py-2 text-xs outline-none lg:col-span-2"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          />
          <button
            type="submit"
            disabled={creating || !newUserId}
            className="chrono-btn-primary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs cursor-pointer disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {creating ? 'Adding...' : 'Add Entry'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs" style={{ color: 'var(--ink-muted)' }}>
          <input
            type="text"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            placeholder="Category"
            className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
            style={{
              background: 'var(--canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          />
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={newBillable}
              onChange={(e) => setNewBillable(e.target.checked)}
            />
            Billable
          </label>
        </div>
      </form>

      <div className="chrono-card overflow-x-auto">
        <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--ink)' }}>
          Organization Timesheet Entries
        </h2>
        {loading && sessions.length === 0 ? (
          <EmptyState message="Loading timesheet entries..." />
        ) : sessions.length === 0 ? (
          <EmptyState message="No timesheet entries found." />
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr
                className="border-b font-mono-tabular text-[11px] uppercase tracking-wider"
                style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
              >
                <th className="py-2 pr-3">Employee</th>
                <th className="py-2 px-3">Date</th>
                <th className="py-2 px-3">Title</th>
                <th className="py-2 px-3 text-right">Duration</th>
                <th className="py-2 px-3">Billable</th>
                <th className="py-2 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {sessions.map((row) => {
                const isEditing = editingId === row.id
                return (
                  <tr key={row.id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium" style={{ color: 'var(--ink)' }}>
                        {row.employeeName}
                      </div>
                      <div
                        className="font-mono-tabular text-[11px]"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        {row.category}
                      </div>
                    </td>
                    <td
                      className="py-2.5 px-3 font-mono-tabular"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      {row.workDate}
                    </td>
                    <td className="py-2.5 px-3">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full rounded border px-2 py-1 text-xs outline-none"
                          style={{
                            background: 'var(--canvas)',
                            borderColor: 'var(--border-strong)',
                            color: 'var(--ink)',
                          }}
                        />
                      ) : (
                        <span style={{ color: 'var(--ink)' }}>{row.title}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular">
                      {isEditing ? (
                        <input
                          type="number"
                          min={0}
                          max={1440}
                          value={editMinutes}
                          onChange={(e) => setEditMinutes(e.target.value)}
                          className="w-20 rounded border px-2 py-1 text-right text-xs outline-none"
                          style={{
                            background: 'var(--canvas)',
                            borderColor: 'var(--border-strong)',
                            color: 'var(--ink)',
                          }}
                        />
                      ) : (
                        <span style={{ color: 'var(--ink)' }}>
                          {formatDuration(row.durationMinutes)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {isEditing ? (
                        <input
                          type="checkbox"
                          checked={editBillable}
                          onChange={(e) => setEditBillable(e.target.checked)}
                        />
                      ) : (
                        <span style={{ color: row.billable ? 'var(--covered)' : 'var(--ink-muted)' }}>
                          {row.billable ? 'Yes' : 'No'}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pl-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void saveEdit(row.id)}
                              className="chrono-btn-ghost p-1 cursor-pointer"
                              title="Save"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="chrono-btn-ghost p-1 cursor-pointer"
                              title="Cancel"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(row)}
                              className="chrono-btn-ghost p-1 cursor-pointer"
                              title="Edit entry"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(row.id)}
                              className="chrono-btn-ghost p-1 cursor-pointer"
                              title="Delete entry"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
