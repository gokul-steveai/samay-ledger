import type {
  DateKey,
  LeaveEntry,
  SettingsProfile,
  TimeSession,
  WeekdayTargets,
} from '@/core/schemas/domain'

const WEEKDAY_KEYS: Array<keyof WeekdayTargets> = [
  'sun',
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
]

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
export const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

export function toDateKey(date: Date): DateKey {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getTodayKey(now = new Date()): DateKey {
  return toDateKey(now)
}

/** Parse YYYY-MM-DD as a local-noon Date so DST shifts never roll the day backward/forward. */
export function parseDateKey(key: DateKey): Date {
  const parts = key.split('-').map(Number)
  const y = parts[0] ?? 1970
  const m = parts[1] ?? 1
  const d = parts[2] ?? 1
  return new Date(y, m - 1, d, 12, 0, 0, 0)
}

export function addDays(key: DateKey, delta: number): DateKey {
  const dt = parseDateKey(key)
  dt.setDate(dt.getDate() + delta)
  return toDateKey(dt)
}

export function getWeekdayIndex(key: DateKey): number {
  return parseDateKey(key).getDay()
}

export function getWeekStartKey(key: DateKey, weekStartsOn: 0 | 1 = 1): DateKey {
  const dow = getWeekdayIndex(key)
  const diff = (dow - weekStartsOn + 7) % 7
  return addDays(key, -diff)
}

export function getWeekDateKeys(weekStartKey: DateKey): DateKey[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStartKey, i))
}

export function getMonthDateKeys(year: number, monthIndex0: number): DateKey[] {
  const daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate()
  return Array.from({ length: daysInMonth }, (_, i) => {
    const m = String(monthIndex0 + 1).padStart(2, '0')
    const d = String(i + 1).padStart(2, '0')
    return `${year}-${m}-${d}`
  })
}

export function formatShortDate(key: DateKey): string {
  const dt = parseDateKey(key)
  return `${MONTH_SHORT[dt.getMonth()]} ${dt.getDate()}`
}

export function formatDayHeading(key: DateKey): string {
  const dt = parseDateKey(key)
  return `${WEEKDAY_SHORT[dt.getDay()]}, ${MONTH_SHORT[dt.getMonth()]} ${dt.getDate()}`
}

export function formatWeekRange(weekStartKey: DateKey): string {
  const endKey = addDays(weekStartKey, 6)
  const start = parseDateKey(weekStartKey)
  const end = parseDateKey(endKey)
  if (start.getMonth() === end.getMonth()) {
    return `${MONTH_SHORT[start.getMonth()]} ${start.getDate()}-${end.getDate()}`
  }
  return `${MONTH_SHORT[start.getMonth()]} ${start.getDate()} - ${MONTH_SHORT[end.getMonth()]} ${end.getDate()}`
}

export function formatDuration(minutes: number): string {
  const rounded = Math.round(minutes)
  const sign = rounded < 0 ? '-' : ''
  const abs = Math.abs(rounded)
  const h = Math.floor(abs / 60)
  const m = abs % 60
  if (h === 0) return `${sign}${m}m`
  if (m === 0) return `${sign}${h}h`
  return `${sign}${h}h ${m}m`
}

export function formatStopwatch(elapsedMs: number): string {
  const safe = Math.max(0, Math.floor(elapsedMs / 1000))
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = safe % 60
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':')
}

export function getTargetMinutesForDay(
  key: DateKey,
  settings: Pick<SettingsProfile, 'weekdayTargets' | 'targetOverrides'>,
): number {
  const override = settings.targetOverrides[key]
  if (typeof override === 'number') return Math.round(override * 60)
  const dow = getWeekdayIndex(key)
  const wk = WEEKDAY_KEYS[dow] ?? 'mon'
  return Math.round(settings.weekdayTargets[wk] * 60)
}

export function getLeaveMinutesForDay(key: DateKey, leaves: LeaveEntry[]): number {
  return leaves.reduce((sum, leave) => {
    if (key >= leave.startDateKey && key <= leave.endDateKey) {
      return sum + Math.round(leave.hoursCredited * 60)
    }
    return sum
  }, 0)
}

export function getSessionDurationMinutes(session: TimeSession, nowMs: number): number {
  if (session.endAt === null) {
    return Math.max(0, (nowMs - session.startAt) / 60000)
  }
  return Math.max(0, session.durationMinutes)
}

export interface DaySummary {
  dateKey: DateKey
  dayNumber: number
  weekdayLabel: string
  loggedMinutes: number
  rawTargetMinutes: number
  leaveMinutes: number
  effectiveTargetMinutes: number
  deltaMinutes: number
  progressPct: number
  hasLiveSession: boolean
  isLeaveDay: boolean
  status: 'covered' | 'in_progress' | 'deficit' | 'off' | 'upcoming'
}

export function computeDaySummary(
  key: DateKey,
  sessions: TimeSession[],
  leaves: LeaveEntry[],
  settings: Pick<SettingsProfile, 'weekdayTargets' | 'targetOverrides'>,
  todayKey: DateKey,
  nowMs: number,
  holidayDates?: ReadonlySet<DateKey>,
): DaySummary {
  const dt = parseDateKey(key)
  const daySessions = sessions.filter((s) => s.dateKey === key)
  const loggedMinutes = daySessions.reduce(
    (sum, s) => sum + getSessionDurationMinutes(s, nowMs),
    0,
  )
  const hasLiveSession = daySessions.some((s) => s.endAt === null)
  const isHoliday = Boolean(holidayDates?.has(key))
  const rawTargetMinutes = isHoliday ? 0 : getTargetMinutesForDay(key, settings)
  const leaveMinutes = getLeaveMinutesForDay(key, leaves)
  const effectiveTargetMinutes = isHoliday ? 0 : Math.max(0, rawTargetMinutes - leaveMinutes)
  const deltaMinutes = loggedMinutes - effectiveTargetMinutes
  const progressPct =
    effectiveTargetMinutes > 0
      ? Math.min(100, (loggedMinutes / effectiveTargetMinutes) * 100)
      : loggedMinutes > 0
        ? 100
        : 0
  const isLeaveDay = isHoliday || (leaveMinutes > 0 && effectiveTargetMinutes === 0)

  let status: DaySummary['status']
  if (isLeaveDay || (rawTargetMinutes === 0 && loggedMinutes === 0)) {
    status = 'off'
  } else if (effectiveTargetMinutes > 0 && loggedMinutes >= effectiveTargetMinutes) {
    status = 'covered'
  } else if (hasLiveSession || key === todayKey) {
    status = 'in_progress'
  } else if (key < todayKey && effectiveTargetMinutes > 0) {
    status = 'deficit'
  } else {
    status = 'upcoming'
  }

  return {
    dateKey: key,
    dayNumber: dt.getDate(),
    weekdayLabel: WEEKDAY_SHORT[dt.getDay()] ?? 'Day',
    loggedMinutes,
    rawTargetMinutes,
    leaveMinutes,
    effectiveTargetMinutes,
    deltaMinutes,
    progressPct,
    hasLiveSession,
    isLeaveDay,
    status,
  }
}

export interface WeekSummary {
  weekStartKey: DateKey
  days: DaySummary[]
  totalLoggedMinutes: number
  totalRawTargetMinutes: number
  totalLeaveMinutes: number
  totalEffectiveTargetMinutes: number
  deltaMinutes: number
  progressPct: number
  remainingWorkDays: number
  recommendedDailyMinutes: number
  categoryTotals: Array<{ category: string; minutes: number; pct: number }>
}

export function computeWeekSummary(
  weekStartKey: DateKey,
  sessions: TimeSession[],
  leaves: LeaveEntry[],
  settings: Pick<SettingsProfile, 'weekdayTargets' | 'targetOverrides'>,
  todayKey: DateKey,
  nowMs: number,
  holidayDates?: ReadonlySet<DateKey>,
): WeekSummary {
  const keys = getWeekDateKeys(weekStartKey)
  const days = keys.map((k) =>
    computeDaySummary(k, sessions, leaves, settings, todayKey, nowMs, holidayDates),
  )
  const totalLoggedMinutes = days.reduce((s, d) => s + d.loggedMinutes, 0)
  const totalRawTargetMinutes = days.reduce((s, d) => s + d.rawTargetMinutes, 0)
  const totalLeaveMinutes = days.reduce((s, d) => s + d.leaveMinutes, 0)
  const totalEffectiveTargetMinutes = days.reduce(
    (s, d) => s + d.effectiveTargetMinutes,
    0,
  )
  const deltaMinutes = totalLoggedMinutes - totalEffectiveTargetMinutes
  const progressPct =
    totalEffectiveTargetMinutes > 0
      ? Math.min(100, (totalLoggedMinutes / totalEffectiveTargetMinutes) * 100)
      : totalLoggedMinutes > 0
        ? 100
        : 0

  const remainingWorkDays = days.filter(
    (d) => d.dateKey >= todayKey && d.effectiveTargetMinutes > 0,
  ).length
  const remainingMinutes = Math.max(0, totalEffectiveTargetMinutes - totalLoggedMinutes)
  const recommendedDailyMinutes =
    remainingWorkDays > 0 ? remainingMinutes / remainingWorkDays : remainingMinutes

  const keySet = new Set(keys)
  const catMap = new Map<string, number>()
  for (const s of sessions) {
    if (!keySet.has(s.dateKey)) continue
    const mins = getSessionDurationMinutes(s, nowMs)
    catMap.set(s.category, (catMap.get(s.category) ?? 0) + mins)
  }
  const categoryTotals = Array.from(catMap.entries())
    .map(([category, minutes]) => ({
      category,
      minutes,
      pct: totalLoggedMinutes > 0 ? (minutes / totalLoggedMinutes) * 100 : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes)

  return {
    weekStartKey,
    days,
    totalLoggedMinutes,
    totalRawTargetMinutes,
    totalLeaveMinutes,
    totalEffectiveTargetMinutes,
    deltaMinutes,
    progressPct,
    remainingWorkDays,
    recommendedDailyMinutes,
    categoryTotals,
  }
}

export function createId(): string {
  return crypto.randomUUID()
}
