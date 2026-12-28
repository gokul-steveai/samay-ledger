import type { DaySummary } from './date'

export type DayMoodKey =
  | 'leave'
  | 'covered'
  | 'partial'
  | 'deficit'
  | 'rest'
  | 'upcoming'

export interface DayMoodStyle {
  key: DayMoodKey
  label: string
  bg: string
  border: string
  dot: string
  text: string
}

const MOOD_STYLES: Record<DayMoodKey, DayMoodStyle> = {
  covered: {
    key: 'covered',
    label: 'Covered',
    bg: 'var(--covered-soft)',
    border: 'var(--covered)',
    dot: 'var(--covered)',
    text: 'var(--covered)',
  },
  partial: {
    key: 'partial',
    label: 'In progress',
    bg: 'var(--warning-soft)',
    border: 'var(--warning)',
    dot: 'var(--warning)',
    text: 'var(--warning)',
  },
  leave: {
    key: 'leave',
    label: 'Leave',
    bg: 'rgba(139, 92, 246, 0.14)',
    border: 'rgba(139, 92, 246, 0.45)',
    dot: '#8B5CF6',
    text: '#7C3AED',
  },
  deficit: {
    key: 'deficit',
    label: 'Missed',
    bg: 'var(--danger-soft)',
    border: 'rgba(225, 29, 72, 0.35)',
    dot: 'var(--danger)',
    text: 'var(--danger)',
  },
  rest: {
    key: 'rest',
    label: 'Off day',
    bg: 'var(--surface)',
    border: 'var(--border)',
    dot: 'var(--ink-muted)',
    text: 'var(--ink-muted)',
  },
  upcoming: {
    key: 'upcoming',
    label: 'Upcoming',
    bg: 'var(--canvas)',
    border: 'var(--border)',
    dot: 'var(--border-strong)',
    text: 'var(--ink-muted)',
  },
}

export const DAY_MOOD_LEGEND: DayMoodStyle[] = [
  MOOD_STYLES.covered,
  MOOD_STYLES.partial,
  MOOD_STYLES.leave,
  MOOD_STYLES.deficit,
  MOOD_STYLES.rest,
]

export function getDayMood(day: DaySummary): DayMoodStyle {
  if (day.isLeaveDay) return MOOD_STYLES.leave
  if (day.status === 'covered') return MOOD_STYLES.covered
  if (day.loggedMinutes > 0) return MOOD_STYLES.partial
  if (day.status === 'deficit') return MOOD_STYLES.deficit
  if (day.effectiveTargetMinutes === 0) return MOOD_STYLES.rest
  return MOOD_STYLES.upcoming
}
