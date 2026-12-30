import type {
  DateKey,
  LeaveEntry,
  SettingsProfile,
  TimeSession,
} from '@/core/schemas/domain'
import {
  addDays,
  computeDaySummary,
  computeWeekSummary,
  formatDuration,
  formatWeekRange,
  getMonthDateKeys,
  MONTH_SHORT,
  type DaySummary,
} from './date'

export type ReportMode = 'weekly' | 'monthly' | 'short_time' | 'upcoming'

export interface ReportData {
  periodLabel: string
  defaultSubject: string
  days: DaySummary[]
  editableDays: DaySummary[]
  totalLogged: number
  totalTarget: number
  totalLeave: number
  delta: number
  pct: number
  categories: Array<{ category: string; minutes: number; pct: number }>
  keySet: Set<DateKey>
}

export function computeReportData(input: {
  mode: ReportMode
  todayKey: DateKey
  activeWeekStartKey: DateKey
  monthYear?: number
  month0?: number
  sessions: TimeSession[]
  leaves: LeaveEntry[]
  settings: Pick<SettingsProfile, 'weekdayTargets' | 'targetOverrides'>
  nowMs: number
  holidayDates?: ReadonlySet<DateKey>
}): ReportData {
  const { mode, todayKey, activeWeekStartKey, sessions, leaves, settings, nowMs, holidayDates } = input

  if (mode === 'monthly') {
    const year = input.monthYear ?? (Number(todayKey.slice(0, 4)) || 2026)
    const month0 = input.month0 ?? Math.max(0, (Number(todayKey.slice(5, 7)) || 1) - 1)
    const keys = getMonthDateKeys(year, month0)
    const days = keys.map((k) =>
      computeDaySummary(k, sessions, leaves, settings, todayKey, nowMs, holidayDates),
    )
    const totalLogged = days.reduce((s, d) => s + d.loggedMinutes, 0)
    const totalTarget = days.reduce((s, d) => s + d.effectiveTargetMinutes, 0)
    const totalLeave = days.reduce((s, d) => s + d.leaveMinutes, 0)
    const keySet = new Set(keys)
    const catMap = new Map<string, number>()
    for (const s of sessions) {
      if (!keySet.has(s.dateKey)) continue
      catMap.set(s.category, (catMap.get(s.category) ?? 0) + s.durationMinutes)
    }
    const categories = Array.from(catMap.entries())
      .map(([category, minutes]) => ({
        category,
        minutes,
        pct: totalLogged > 0 ? (minutes / totalLogged) * 100 : 0,
      }))
      .sort((a, b) => b.minutes - a.minutes)

    return {
      periodLabel: `${MONTH_SHORT[month0]} ${year}`,
      defaultSubject: `Monthly Time Report: ${MONTH_SHORT[month0]} ${year}`,
      days,
      editableDays: days.filter((d) => d.dateKey <= todayKey).slice(-7),
      totalLogged,
      totalTarget,
      totalLeave,
      delta: totalLogged - totalTarget,
      pct: totalTarget > 0 ? Math.min(100, (totalLogged / totalTarget) * 100) : 0,
      categories,
      keySet,
    }
  }

  if (mode === 'upcoming') {
    const keys = Array.from({ length: 7 }, (_, i) => addDays(todayKey, i))
    const days = keys.map((k) =>
      computeDaySummary(k, sessions, leaves, settings, todayKey, nowMs, holidayDates),
    )
    const totalTarget = days.reduce((s, d) => s + d.effectiveTargetMinutes, 0)
    const totalLeave = days.reduce((s, d) => s + d.leaveMinutes, 0)
    const totalLogged = days.reduce((s, d) => s + d.loggedMinutes, 0)

    return {
      periodLabel: `Upcoming 7 Days (${todayKey} - ${keys[6]})`,
      defaultSubject: `Upcoming Schedule: ${todayKey} to ${keys[6]}`,
      days,
      editableDays: days,
      totalLogged,
      totalTarget,
      totalLeave,
      delta: totalLogged - totalTarget,
      pct: totalTarget > 0 ? Math.min(100, (totalLogged / totalTarget) * 100) : 0,
      categories: [],
      keySet: new Set(keys),
    }
  }

  const week = computeWeekSummary(
    activeWeekStartKey,
    sessions,
    leaves,
    settings,
    todayKey,
    nowMs,
    holidayDates,
  )
  const range = formatWeekRange(activeWeekStartKey)

  return {
    periodLabel:
      mode === 'short_time' ? `Short-Time Alert · ${range}` : `Week of ${range}`,
    defaultSubject:
      mode === 'short_time'
        ? `Short-Time Notice: ${formatDuration(Math.max(0, -week.deltaMinutes))} remaining (${range})`
        : `Weekly Time Report: ${range}`,
    days: week.days,
    editableDays: week.days,
    totalLogged: week.totalLoggedMinutes,
    totalTarget: week.totalEffectiveTargetMinutes,
    totalLeave: week.totalLeaveMinutes,
    delta: week.deltaMinutes,
    pct: week.progressPct,
    categories: week.categoryTotals,
    keySet: new Set(week.days.map((d) => d.dateKey)),
  }
}

export function buildAutoDraftNote(mode: ReportMode, data: ReportData): string {
  if (mode === 'short_time') {
    const short = Math.max(0, -data.delta)
    return short > 0
      ? `Reminder: ${formatDuration(data.totalLogged)} logged of ${formatDuration(data.totalTarget)}. ${formatDuration(short)} remains to meet the weekly target.`
      : `All set: ${formatDuration(data.totalLogged)} logged, meeting the ${formatDuration(data.totalTarget)} target.`
  }
  if (mode === 'upcoming') {
    const leaveDays = data.days.filter((d) => d.isLeaveDay).length
    return `Upcoming 7-day plan: ${formatDuration(data.totalTarget)} scheduled${leaveDays > 0 ? ` with ${leaveDays} leave day(s)` : ''}.`
  }
  const top = data.categories[0]?.category
  return `${data.periodLabel} summary: ${formatDuration(data.totalLogged)} logged of ${formatDuration(data.totalTarget)} (${Math.round(data.pct)}% coverage)${top ? `. Primary focus: ${top}.` : '.'}`
}
