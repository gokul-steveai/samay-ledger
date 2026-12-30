import type {
  DateKey,
  LeaveEntry,
  SettingsProfile,
  TimeSession,
} from '@/core/schemas/domain'
import {
  addDays,
  computeDaySummary,
  getSessionDurationMinutes,
} from './date'

export interface DailyMetricPoint {
  dateKey: DateKey
  label: string
  loggedMinutes: number
  targetMinutes: number
  billableMinutes: number
  status: 'covered' | 'in_progress' | 'deficit' | 'off' | 'upcoming'
}

export interface UserAnalytics {
  totalLogged30d: number
  totalTarget30d: number
  billableMinutes30d: number
  billableRatioPct: number
  targetHitRatePct: number
  currentStreakDays: number
  avgSessionMinutes: number
  sessionCount30d: number
  activeDays30d: number
  last14Days: DailyMetricPoint[]
  categoryBreakdown: Array<{ category: string; minutes: number; pct: number }>
  sourceBreakdown: Array<{ source: string; count: number; pct: number }>
}

export function computeUserAnalytics(
  sessions: TimeSession[],
  leaves: LeaveEntry[],
  settings: Pick<SettingsProfile, 'weekdayTargets' | 'targetOverrides'>,
  todayKey: DateKey,
  nowMs: number,
  holidayDates?: ReadonlySet<DateKey>,
): UserAnalytics {
  const start30 = addDays(todayKey, -29)
  const sessions30 = sessions.filter(
    (s) => s.dateKey >= start30 && s.dateKey <= todayKey,
  )

  let totalLogged30d = 0
  let totalTarget30d = 0
  let billableMinutes30d = 0
  let workDays30 = 0
  let hitDays30 = 0
  const activeDaySet = new Set<string>()
  const catMap = new Map<string, number>()
  const srcMap = new Map<string, number>()

  for (const s of sessions30) {
    const mins = getSessionDurationMinutes(s, nowMs)
    totalLogged30d += mins
    if (s.billable) billableMinutes30d += mins
    if (mins > 0) activeDaySet.add(s.dateKey)
    catMap.set(s.category, (catMap.get(s.category) ?? 0) + mins)
    srcMap.set(s.source, (srcMap.get(s.source) ?? 0) + 1)
  }

  for (let i = 0; i < 30; i++) {
    const key = addDays(start30, i)
    const day = computeDaySummary(key, sessions, leaves, settings, todayKey, nowMs, holidayDates)
    totalTarget30d += day.effectiveTargetMinutes
    if (day.effectiveTargetMinutes > 0) {
      workDays30 += 1
      if (day.loggedMinutes >= day.effectiveTargetMinutes) {
        hitDays30 += 1
      }
    }
  }

  // Active streak counting backward from today (skipping zero-target rest days)
  let currentStreakDays = 0
  for (let i = 0; i < 60; i++) {
    const key = addDays(todayKey, -i)
    const day = computeDaySummary(key, sessions, leaves, settings, todayKey, nowMs, holidayDates)
    if (day.effectiveTargetMinutes === 0 && day.loggedMinutes === 0) {
      continue
    }
    if (day.loggedMinutes > 0 && (day.effectiveTargetMinutes === 0 || day.status === 'covered')) {
      currentStreakDays += 1
    } else if (i === 0 && day.loggedMinutes > 0) {
      currentStreakDays += 1
    } else if (i > 0) {
      break
    }
  }

  const last14Days: DailyMetricPoint[] = []
  for (let i = 13; i >= 0; i--) {
    const key = addDays(todayKey, -i)
    const day = computeDaySummary(key, sessions, leaves, settings, todayKey, nowMs, holidayDates)
    const billableMinutes = sessions
      .filter((s) => s.dateKey === key && s.billable)
      .reduce((sum, s) => sum + getSessionDurationMinutes(s, nowMs), 0)
    last14Days.push({
      dateKey: key,
      label: `${day.weekdayLabel} ${day.dayNumber}`,
      loggedMinutes: day.loggedMinutes,
      targetMinutes: day.effectiveTargetMinutes,
      billableMinutes,
      status: day.status,
    })
  }

  const categoryBreakdown = Array.from(catMap.entries())
    .map(([category, minutes]) => ({
      category,
      minutes,
      pct: totalLogged30d > 0 ? (minutes / totalLogged30d) * 100 : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes)

  const totalCount = sessions30.length
  const sourceBreakdown = Array.from(srcMap.entries())
    .map(([source, count]) => ({
      source,
      count,
      pct: totalCount > 0 ? (count / totalCount) * 100 : 0,
    }))
    .sort((a, b) => b.count - a.count)

  return {
    totalLogged30d,
    totalTarget30d,
    billableMinutes30d,
    billableRatioPct: totalLogged30d > 0 ? (billableMinutes30d / totalLogged30d) * 100 : 0,
    targetHitRatePct: workDays30 > 0 ? (hitDays30 / workDays30) * 100 : 0,
    currentStreakDays,
    avgSessionMinutes: totalCount > 0 ? totalLogged30d / totalCount : 0,
    sessionCount30d: totalCount,
    activeDays30d: activeDaySet.size,
    last14Days,
    categoryBreakdown,
    sourceBreakdown,
  }
}
