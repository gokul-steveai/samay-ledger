import { describe, expect, it } from 'vitest'
import {
  addDays,
  computeDaySummary,
  computeWeekSummary,
  formatDuration,
  formatStopwatch,
  getWeekStartKey,
} from './date'
import { createDefaultSettings } from '@/core/config/defaults'
import type { LeaveEntry, TimeSession } from '@/core/schemas/domain'

describe('date & ledger math engine', () => {
  it('computes Monday week starts accurately', () => {
    expect(getWeekStartKey('2026-12-24', 1)).toBe('2026-12-21')
    expect(getWeekStartKey('2026-12-27', 1)).toBe('2026-12-21')
    expect(getWeekStartKey('2026-12-21', 1)).toBe('2026-12-21')
  })

  it('adds days safely across month and year boundaries', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('formats durations and stopwatches cleanly', () => {
    expect(formatDuration(0)).toBe('0m')
    expect(formatDuration(90)).toBe('1h 30m')
    expect(formatDuration(-120)).toBe('-2h')
    expect(formatStopwatch(3661000)).toBe('01:01:01')
  })

  it('credits leave entries against daily and weekly targets', () => {
    const settings = createDefaultSettings()
    const sessions: TimeSession[] = [
      {
        id: 's1',
        dateKey: '2026-12-21',
        startAt: 1000,
        endAt: 1000 + 8 * 3600000,
        durationMinutes: 480,
        title: 'Build kernel',
        category: 'Engineering',
        tags: [],
        source: 'manual',
        billable: false,
        notes: '',
        updatedAt: 1000,
      },
    ]
    const leaves: LeaveEntry[] = [
      {
        id: 'l1',
        startDateKey: '2026-12-22',
        endDateKey: '2026-12-22',
        type: 'pto',
        hoursCredited: 8,
        note: 'Personal day',
        updatedAt: 1000,
      },
    ]

    const mon = computeDaySummary('2026-12-21', sessions, leaves, settings, '2026-12-24', 5000)
    const tue = computeDaySummary('2026-12-22', sessions, leaves, settings, '2026-12-24', 5000)
    expect(mon.status).toBe('covered')
    expect(tue.isLeaveDay).toBe(true)
    expect(tue.effectiveTargetMinutes).toBe(0)

    const week = computeWeekSummary('2026-12-21', sessions, leaves, settings, '2026-12-24', 5000)
    expect(week.totalRawTargetMinutes).toBe(40 * 60)
    expect(week.totalLeaveMinutes).toBe(8 * 60)
    expect(week.totalEffectiveTargetMinutes).toBe(32 * 60)
    expect(week.totalLoggedMinutes).toBe(8 * 60)
  })
})
