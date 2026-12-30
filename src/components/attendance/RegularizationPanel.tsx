'use client'

import { useEffect, useState } from 'react'
import { Clock, Send } from 'lucide-react'
import { toast } from 'sonner'
import { FIELD_STYLE } from '@/components/ui/fieldStyles'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { API_ROUTES } from '@/core/config/constants'
import { getTodayKey } from '@/core/utils/date'
import type { RegularizationItem } from '@/modules/approvals/domain'

export function RegularizationPanel() {
  const [items, setItems] = useState<RegularizationItem[]>([])
  const [reloadTick, setReloadTick] = useState(0)
  const [workDate, setWorkDate] = useState(() => getTodayKey())
  const [requestedCheckIn, setRequestedCheckIn] = useState('09:30')
  const [requestedCheckOut, setRequestedCheckOut] = useState('18:30')
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    fetch(API_ROUTES.HRMS_REGULARIZATIONS)
      .then((res) => res.json())
      .then((data: { regularizations?: RegularizationItem[] }) => {
        if (active) setItems(data.regularizations ?? [])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [reloadTick])

  const handleSubmit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!reason.trim()) return
    setSubmitting(true)
    try {
      const res = await fetch(API_ROUTES.HRMS_REGULARIZATIONS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workDate,
          requestedCheckIn,
          requestedCheckOut,
          reason: reason.trim(),
        }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? 'Failed to submit regularization request.')
        return
      }
      toast.success('Attendance regularization submitted')
      setReason('')
      setReloadTick((tick) => tick + 1)
    } catch {
      toast.error('Network error submitting request.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="chrono-card space-y-4">
      <div className="flex items-center gap-2">
        <Clock className="h-4 w-4" style={{ color: 'var(--accent)' }} />
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Attendance Regularization
          </h2>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            Request a correction if you missed a clock-in or clock-out.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
        <input
          type="date"
          value={workDate}
          onChange={(event) => setWorkDate(event.target.value)}
          className="rounded-lg border px-3 py-2 text-xs"
          style={FIELD_STYLE}
          aria-label="Regularization date"
          required
        />
        <input
          type="time"
          value={requestedCheckIn}
          onChange={(event) => setRequestedCheckIn(event.target.value)}
          className="rounded-lg border px-3 py-2 text-xs"
          style={FIELD_STYLE}
          aria-label="Requested check-in time"
          required
        />
        <input
          type="time"
          value={requestedCheckOut}
          onChange={(event) => setRequestedCheckOut(event.target.value)}
          className="rounded-lg border px-3 py-2 text-xs"
          style={FIELD_STYLE}
          aria-label="Requested check-out time"
          required
        />
        <button
          type="submit"
          disabled={submitting}
          className="chrono-btn-primary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs cursor-pointer disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          {submitting ? 'Sending...' : 'Request Fix'}
        </button>
        <input
          type="text"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Reason (e.g. Forgot to clock in during client call)"
          className="sm:col-span-4 rounded-lg border px-3 py-2 text-xs"
          style={FIELD_STYLE}
          required
        />
      </form>

      {items.length > 0 && (
        <div className="divide-y pt-1" style={{ borderColor: 'var(--border)' }}>
          {items.slice(0, 5).map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="min-w-0">
                <p className="font-mono-tabular font-medium" style={{ color: 'var(--ink)' }}>
                  {item.workDate} · {item.requestedCheckIn} to {item.requestedCheckOut}
                </p>
                <p className="truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {item.reason}
                </p>
              </div>
              <StatusBadge status={item.status} />
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
