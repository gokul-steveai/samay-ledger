'use client'

import { useState } from 'react'
import { Clock, Palmtree, Play, Plus, Square, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import type { DateKey, TimeSession } from '@/core/schemas/domain'
import {
  formatDayHeading,
  formatDuration,
  getSessionDurationMinutes,
  getTodayKey,
} from '@/core/utils/date'
import { useChronoStore } from '@/stores/useChronoStore'
import { useAuthStore } from '@/stores/useAuthStore'

const CATEGORY_DOT: Record<string, string> = {
  'Deep Work': '#5CE6A0',
  Engineering: '#38BDF8',
  Design: '#A78BFA',
  Meetings: '#F59E0B',
  Planning: '#F472B6',
  Operations: '#94A3B8',
}

export function DayDetailPanel({
  dateKey,
  effectiveTargetMinutes,
  loggedMinutes,
  leaveMinutes,
  nowMs,
  onClose,
}: {
  dateKey: DateKey
  effectiveTargetMinutes: number
  loggedMinutes: number
  leaveMinutes: number
  nowMs: number
  onClose: () => void
}) {
  const sessions = useChronoStore((s) => s.sessions)
  const leaves = useChronoStore((s) => s.leaves)
  const holidays = useChronoStore((s) => s.holidays)
  const settings = useChronoStore((s) => s.settings)
  const checkInNow = useChronoStore((s) => s.checkInNow)
  const startFromSpecificTime = useChronoStore((s) => s.startFromSpecificTime)
  const checkOutLive = useChronoStore((s) => s.checkOutLive)
  const addSession = useChronoStore((s) => s.addSession)
  const deleteSession = useChronoStore((s) => s.deleteSession)
  const restoreLastDeletedSession = useChronoStore((s) => s.restoreLastDeletedSession)
  const addLeave = useChronoStore((s) => s.addLeave)
  const markDayOff = useChronoStore((s) => s.markDayOff)
  const deleteLeave = useChronoStore((s) => s.deleteLeave)
  const canWrite = useAuthStore((s) => s.can('sessions:write'))
  const isAdmin = useAuthStore((s) => s.can('members:manage'))

  const [mode, setMode] = useState<'none' | 'manual' | 'time'>('none')
  const [title, setTitle] = useState('')
  const [minutes, setMinutes] = useState('60')
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('')
  const [category, setCategory] = useState(settings.categories[0] ?? 'Deep Work')
  const [billable, setBillable] = useState(false)

  const daySessions: TimeSession[] = sessions.filter((s) => s.dateKey === dateKey)
  const dayLeaves = leaves.filter(
    (l) => l.startDateKey <= dateKey && l.endDateKey >= dateKey,
  )
  const holiday = holidays.find((item) => item.holidayDate === dateKey) ?? null
  const isOrgOffDay = Boolean(holiday) || effectiveTargetMinutes === 0
  const hasLeave = dayLeaves.length > 0
  const liveSession = sessions.find((s) => s.endAt === null)
  const todayKey = getTodayKey()
  const isToday = dateKey === todayKey
  const isFuture = dateKey > todayKey
  const canLogTimeOnDay = canWrite && !isFuture && (!isOrgOffDay || isAdmin)
  const remaining = Math.max(0, effectiveTargetMinutes - loggedMinutes)

  const handleAdd = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    const mins = Math.max(1, Number(minutes) || 60)
    await addSession({
      dateKey,
      durationMinutes: mins,
      title: title || `${category} session`,
      category,
      billable,
      source: 'manual',
    })
    setTitle('')
    setMinutes('60')
    setMode('none')
    toast.success(`logged ${formatDuration(mins)}`)
  }

  const handleSpecificTime = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    const created = await startFromSpecificTime({
      dateKey,
      startTime,
      endTime: endTime.trim() || undefined,
      category,
      title,
      billable,
    })
    setTitle('')
    setEndTime('')
    setMode('none')
    if (created.endAt === null) {
      toast.success(`live timer started from ${startTime}`)
    } else {
      toast.success(`logged ${formatDuration(created.durationMinutes)} (${startTime}–${endTime})`)
      toast.success(`logged ${formatDuration(created.durationMinutes)} (${startTime}-${endTime})`)
    }
  }

  const handleDelete = async (id: string) => {
    await deleteSession(id)
    toast('session removed', {
      action: {
        label: 'Undo',
        onClick: () => void restoreLastDeletedSession(),
      },
    })
  }

  const handleMarkOff = async () => {
    const defaultHrs = effectiveTargetMinutes > 0 ? effectiveTargetMinutes / 60 : 8
    try {
      await markDayOff(dateKey, defaultHrs, 'Marked off')
      toast.success(`${formatDayHeading(dateKey)} marked off`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to mark day off')
    }
  }

  const handleMarkHalfDay = async () => {
    const fullHrs = effectiveTargetMinutes > 0 ? effectiveTargetMinutes / 60 : 8
    const halfHrs = Math.round((fullHrs / 2) * 100) / 100
    try {
      await addLeave({
        startDateKey: dateKey,
        endDateKey: dateKey,
        type: 'half_day',
        hoursCredited: halfHrs,
        note: 'Half day (0.5d PTO)',
      })
      toast.success(`${formatDayHeading(dateKey)} marked half day (${halfHrs}h credited, 0.5d PTO)`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to mark half day')
    }
  }

  return (
    <div className="border-t pt-5 mt-5" style={{ borderColor: 'var(--border)' }}>
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 flex-wrap">
          <h3 className="text-sm font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
            {formatDayHeading(dateKey)}
          </h3>
          <span className="font-mono-tabular text-xs" style={{ color: 'var(--ink-muted)' }}>
            {dateKey}
          </span>
          <span className="font-mono-tabular text-xs">
            <span style={{ color: 'var(--ink)' }}>{formatDuration(loggedMinutes)}</span>
            <span style={{ color: 'var(--ink-muted)' }}>
              {' '}/ {formatDuration(effectiveTargetMinutes)}
              {remaining > 0 ? ` · ${formatDuration(remaining)} left` : ' · covered'}
            </span>
          </span>
          {holiday && (
            <span
              className="chrono-pill"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              holiday:{holiday.name}
            </span>
          )}
          {leaveMinutes > 0 && (
            <span
              className="chrono-pill"
              style={{ background: 'var(--covered-soft)', color: 'var(--covered)' }}
            >
              leave:{formatDuration(leaveMinutes)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {canLogTimeOnDay && isToday && (
            <button
              type="button"
              onClick={async () => {
                if (liveSession) {
                  const done = await checkOutLive()
                  if (done) toast.success(`logged ${formatDuration(done.durationMinutes)}`)
                } else {
                  await checkInNow(dateKey)
                  toast.success('checked in')
                }
              }}
              className="chrono-btn-primary inline-flex items-center gap-1.5 px-2.5 py-1 text-xs cursor-pointer"
            >
              {liveSession ? (
                <>
                  <Square className="h-3 w-3 fill-current" /> stop
                </>
              ) : (
                <>
                  <Play className="h-3 w-3 fill-current" /> start
                </>
              )}
            </button>
          )}
          {canWrite && (
            <>
              <button
                type="button"
                disabled={!canLogTimeOnDay}
                title={
                  isFuture
                    ? 'Cannot log time for a future date'
                    : isOrgOffDay && !isAdmin
                      ? 'Only an Admin can log time on a holiday or off day'
                      : undefined
                }
                onClick={() => setMode(mode === 'time' ? 'none' : 'time')}
                className="chrono-btn-ghost inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                style={{
                  borderColor: mode === 'time' ? 'var(--accent)' : undefined,
                  color: mode === 'time' ? 'var(--accent)' : undefined,
                }}
              >
                <Clock className="h-3 w-3" /> from time
              </button>
              <button
                type="button"
                disabled={!canLogTimeOnDay}
                title={
                  isFuture
                    ? 'Cannot log time for a future date'
                    : isOrgOffDay && !isAdmin
                      ? 'Only an Admin can log time on a holiday or off day'
                      : undefined
                }
                onClick={() => setMode(mode === 'manual' ? 'none' : 'manual')}
                className="chrono-btn-ghost inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                style={{
                  borderColor: mode === 'manual' ? 'var(--accent)' : undefined,
                  color: mode === 'manual' ? 'var(--accent)' : undefined,
                }}
              >
                <Plus className="h-3 w-3" /> log
              </button>
              <button
                type="button"
                disabled={hasLeave || isOrgOffDay}
                title={
                  isOrgOffDay
                    ? 'Already an organization holiday or weekend off day'
                    : hasLeave
                      ? 'Leave is already applied for this date'
                      : 'Half day (0.5d deducted from PTO)'
                }
                onClick={handleMarkHalfDay}
                className="chrono-btn-ghost inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                half day
              </button>
              <button
                type="button"
                disabled={hasLeave || isOrgOffDay}
                title={
                  isOrgOffDay
                    ? 'Already an organization holiday or weekend off day'
                    : hasLeave
                      ? 'Leave is already applied for this date'
                      : undefined
                }
                onClick={handleMarkOff}
                className="chrono-btn-ghost inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Palmtree className="h-3 w-3" /> {hasLeave ? 'leave applied' : 'off'}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md opacity-70 hover:opacity-100 cursor-pointer"
            style={{ color: 'var(--ink-muted)' }}
            aria-label="Close inspector"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Start From Specific Time Form */}
      {mode === 'time' && canWrite && (
        <form
          onSubmit={handleSpecificTime}
          className="mb-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5 pb-4 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <label className="sm:col-span-2 block">
            <span className="text-[10px] font-mono-tabular uppercase block mb-1" style={{ color: 'var(--ink-muted)' }}>
              start time
            </span>
            <input
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono-tabular outline-none"
              style={{ background: 'var(--canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
            />
          </label>
          <label className="sm:col-span-2 block">
            <span className="text-[10px] font-mono-tabular uppercase block mb-1" style={{ color: 'var(--ink-muted)' }}>
              end (optional)
            </span>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono-tabular outline-none"
              style={{ background: 'var(--canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
            />
          </label>
          <label className="sm:col-span-4 block">
            <span className="text-[10px] font-mono-tabular uppercase block mb-1" style={{ color: 'var(--ink-muted)' }}>
              session title
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Leave end blank to run live"
              className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none"
              style={{ background: 'var(--canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
            />
          </label>
          <label className="sm:col-span-2 block">
            <span className="text-[10px] font-mono-tabular uppercase block mb-1" style={{ color: 'var(--ink-muted)' }}>
              category
            </span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
              style={{ background: 'var(--canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
            >
              {settings.categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <div className="sm:col-span-2 flex items-end">
            <button type="submit" className="chrono-btn-primary w-full px-3 py-1.5 text-xs cursor-pointer">
              {endTime.trim() ? 'save range' : 'start live'}
            </button>
          </div>
          <label className="sm:col-span-12 inline-flex items-center gap-1.5 text-xs cursor-pointer" style={{ color: 'var(--ink-muted)' }}>
            <input
              type="checkbox"
              checked={billable}
              onChange={(e) => setBillable(e.target.checked)}
            />
            Billable session
          </label>
        </form>
      )}

      {/* Manual Duration Add Form */}
      {mode === 'manual' && canWrite && (
        <form
          onSubmit={handleAdd}
          className="mb-4 flex flex-col sm:flex-row gap-2 pb-4 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="session title (e.g. Ship auth middleware)"
            className="flex-1 rounded-lg border px-3 py-1.5 text-xs font-mono-tabular outline-none"
            style={{ background: 'var(--canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
          />
          <input
            type="number"
            min={1}
            max={1440}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            className="w-24 rounded-lg border px-2.5 py-1.5 text-xs font-mono-tabular outline-none"
            style={{ background: 'var(--canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
            aria-label="Minutes"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
            style={{ background: 'var(--canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink)' }}
          >
            {settings.categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1.5 px-2 text-xs cursor-pointer" style={{ color: 'var(--ink-muted)' }}>
            <input
              type="checkbox"
              checked={billable}
              onChange={(e) => setBillable(e.target.checked)}
            />
            $
          </label>
          <button type="submit" className="chrono-btn-primary px-3.5 py-1.5 text-xs cursor-pointer">
            commit
          </button>
        </form>
      )}

      {/* Applied Leave Entries for this Day */}
      {dayLeaves.length > 0 && (
        <div
          className="mb-4 divide-y rounded-lg border px-3"
          style={{
            borderColor: 'var(--border)',
            background: 'var(--covered-soft)',
          }}
        >
          {dayLeaves.map((lv) => (
            <div
              key={lv.id}
              className="flex items-center justify-between gap-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Palmtree className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--covered)' }} />
                <span className="font-medium uppercase" style={{ color: 'var(--ink)' }}>
                  {lv.type.replace('_', ' ')}
                </span>
                <span className="font-mono-tabular" style={{ color: 'var(--ink-muted)' }}>
                  {lv.hoursCredited}h
                </span>
                {lv.note && (
                  <span className="truncate" style={{ color: 'var(--ink-muted)' }}>
                    {lv.note}
                  </span>
                )}
              </div>
              {canWrite && lv.type !== 'holiday' ? (
                <button
                  type="button"
                  onClick={async () => {
                    await deleteLeave(lv.id)
                    toast.success('Leave entry removed')
                  }}
                  className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
                  style={{ color: 'var(--ink-muted)' }}
                  aria-label="Remove leave entry"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ) : lv.type === 'holiday' ? (
                <span
                  className="font-mono-tabular text-[10px] uppercase"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  Manage in Admin
                </span>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {/* Borderless Hairline Ledger Table */}
      {isOrgOffDay && !isAdmin && daySessions.length === 0 ? (
        <div className="py-5 font-mono-tabular text-xs" style={{ color: 'var(--ink-muted)' }}>
          {holiday
            ? `Organization holiday (${holiday.name}): excluded from weekly target hours. Only an Admin can log time on an off day.`
            : 'Off day: only an Admin can log time on this date.'}
        </div>
      ) : isFuture && daySessions.length === 0 ? (
        <div className="py-5 font-mono-tabular text-xs" style={{ color: 'var(--ink-muted)' }}>
          Future date: adding time is disabled. You can still schedule leave with <strong style={{ color: 'var(--ink)' }}>off</strong>.
        </div>
      ) : daySessions.length === 0 ? (
        <div className="py-6 font-mono-tabular text-xs" style={{ color: 'var(--ink-muted)' }}>
          No entries for {dateKey}. Press <kbd className="dev-kbd">C</kbd> to start now or click <strong style={{ color: 'var(--ink)' }}>from time</strong>.
        </div>
      ) : (
        <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
          {daySessions.map((ses) => {
            const mins = getSessionDurationMinutes(ses, nowMs)
            const dot = CATEGORY_DOT[ses.category] ?? 'var(--accent)'
            const startClock = new Date(ses.startAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })
            return (
              <div
                key={ses.id}
                className="group flex items-center justify-between gap-4 py-2.5 -mx-2 px-2 rounded-lg transition-colors"
                style={{ background: ses.endAt === null ? 'var(--accent-soft)' : undefined }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${ses.endAt === null ? 'animate-pulse' : ''}`}
                    style={{ background: dot }}
                  />
                  <span className="font-mono-tabular text-[11px] shrink-0" style={{ color: 'var(--ink-muted)' }}>
                    {startClock}
                  </span>
                  <span className="text-sm font-medium truncate" style={{ color: 'var(--ink)' }}>
                    {ses.title}
                  </span>
                  <span
                    className="hidden sm:inline font-mono-tabular text-[11px]"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {ses.category.toLowerCase()}
                  </span>
                  {ses.billable && (
                    <span
                      className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded border"
                      style={{ borderColor: 'var(--covered)', color: 'var(--covered)' }}
                    >
                      billable
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0 font-mono-tabular">
                  <span className="hidden sm:inline text-[10px] uppercase" style={{ color: 'var(--ink-muted)' }}>
                    {ses.source}
                  </span>
                  <span className="text-xs font-semibold w-14 text-right" style={{ color: 'var(--ink)' }}>
                    {formatDuration(mins)}
                  </span>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(ses.id)}
                      className="p-1 opacity-50 group-hover:opacity-100 cursor-pointer transition-opacity"
                      style={{ color: 'var(--ink-muted)' }}
                      aria-label={`Delete ${ses.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
