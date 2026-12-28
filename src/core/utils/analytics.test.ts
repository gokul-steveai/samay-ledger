import { describe, expect, it } from 'vitest'
import { computeUserAnalytics } from './analytics'
import { createDefaultSettings } from '@/core/config/defaults'
import type { TimeSession } from '@/core/schemas/domain'

describe('computeUserAnalytics', () => {
  it('computes 30d totals, billable ratio, category & source breakdowns', () => {
    const settings = createDefaultSettings()
    const sessions: TimeSession[] = [
      {
        id: 's1',
        dateKey: '2026-12-24',
        startAt: 1000,
        endAt: 1000 + 480 * 60000,
        durationMinutes: 480,
        title: 'API build',
        category: 'Engineering',
        tags: [],
        source: 'live',
        billable: true,
        notes: '',
        updatedAt: 1000,
      },
      {
        id: 's2',
        dateKey: '2026-12-23',
        startAt: 2000,
        endAt: 2000 + 240 * 60000,
        durationMinutes: 240,
        title: 'Design sync',
        category: 'Design',
        tags: [],
        source: 'ai',
        billable: false,
        notes: '',
        updatedAt: 2000,
      },
    ]

    const res = computeUserAnalytics(sessions, [], settings, '2026-12-24', 9999999)
    expect(res.totalLogged30d).toBe(720)
    expect(res.billableMinutes30d).toBe(480)
    expect(Math.round(res.billableRatioPct)).toBe(67)
    expect(res.avgSessionMinutes).toBe(360)
    expect(res.last14Days).toHaveLength(14)
    expect(res.categoryBreakdown[0]?.category).toBe('Engineering')
    expect(res.sourceBreakdown).toHaveLength(2)
    expect(res.currentStreakDays).toBeGreaterThanOrEqual(1)
  })
})
