'use client'

import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/ui/EmptyState'
import { API_ROUTES } from '@/core/config/constants'

interface AuditLogRow {
  id: string
  category: string
  action: string
  entityType: string | null
  entityId: string | null
  summary: string
  createdAt: number
  actor: { name: string; email: string } | null
  target: { name: string; email: string } | null
}

const CATEGORIES = [
  'all',
  'leave',
  'user',
  'timesheet',
  'policy',
  'holiday',
  'organization',
  'email',
  'auth',
] as const

export function OrgAuditLogsPanel() {
  const [category, setCategory] = useState<string>('all')
  const [logs, setLogs] = useState<AuditLogRow[]>([])
  const [loading, setLoading] = useState(true)

  const loadLogs = useCallback(async (selectedCategory: string) => {
    setLoading(true)
    try {
      const qs =
        selectedCategory && selectedCategory !== 'all'
          ? `?category=${encodeURIComponent(selectedCategory)}`
          : ''
      const res = await fetch(`${API_ROUTES.ADMIN_AUDIT_LOGS}${qs}`, {
        cache: 'no-store',
      })
      const json = (await res.json()) as { logs?: AuditLogRow[]; error?: string }
      if (!res.ok) {
        toast.error(json.error ?? 'Unable to load audit logs')
        return
      }
      setLogs(json.logs ?? [])
    } catch {
      toast.error('Network error loading audit logs')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    const qs =
      category && category !== 'all'
        ? `?category=${encodeURIComponent(category)}`
        : ''
    fetch(`${API_ROUTES.ADMIN_AUDIT_LOGS}${qs}`, { cache: 'no-store' })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }: { ok: boolean; json: { logs?: AuditLogRow[]; error?: string } }) => {
        if (!active) return
        if (!ok) {
          toast.error(json.error ?? 'Unable to load audit logs')
          return
        }
        setLogs(json.logs ?? [])
      })
      .catch(() => {
        if (active) toast.error('Network error loading audit logs')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [category])

  return (
    <div className="space-y-4">
      <div className="chrono-card flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map((item) => {
            const active = category === item
            return (
              <button
                key={item}
                type="button"
                onClick={() => setCategory(item)}
                className="chrono-pill uppercase cursor-pointer transition-colors"
                style={{
                  background: active ? 'var(--accent-soft)' : 'var(--surface)',
                  color: active ? 'var(--accent)' : 'var(--ink-muted)',
                  border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                }}
              >
                {item}
              </button>
            )
          })}
        </div>
        <button
          type="button"
          onClick={() => void loadLogs(category)}
          className="chrono-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
          aria-label="Refresh audit logs"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="chrono-card overflow-x-auto">
        <h2 className="text-sm font-semibold mb-3" style={{ color: 'var(--ink)' }}>
          Organization Audit Logs
        </h2>
        {loading && logs.length === 0 ? (
          <EmptyState message="Loading audit logs..." />
        ) : logs.length === 0 ? (
          <EmptyState message="No audit log entries for this category yet." />
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr
                className="border-b font-mono-tabular text-[11px] uppercase tracking-wider"
                style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
              >
                <th className="py-2 pr-3">Time</th>
                <th className="py-2 px-3">Category</th>
                <th className="py-2 px-3">Action</th>
                <th className="py-2 px-3">Summary</th>
                <th className="py-2 px-3">Actor</th>
                <th className="py-2 pl-3">Target</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td
                    className="py-2.5 pr-3 font-mono-tabular whitespace-nowrap"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className="chrono-pill uppercase text-[10px]"
                      style={{
                        background: 'var(--accent-soft)',
                        color: 'var(--accent)',
                      }}
                    >
                      {log.category}
                    </span>
                  </td>
                  <td
                    className="py-2.5 px-3 font-mono-tabular whitespace-nowrap"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {log.action}
                  </td>
                  <td className="py-2.5 px-3" style={{ color: 'var(--ink)' }}>
                    {log.summary}
                  </td>
                  <td className="py-2.5 px-3" style={{ color: 'var(--ink-muted)' }}>
                    {log.actor ? log.actor.name : 'System'}
                  </td>
                  <td className="py-2.5 pl-3" style={{ color: 'var(--ink-muted)' }}>
                    {log.target ? log.target.name : 'Org'}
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
