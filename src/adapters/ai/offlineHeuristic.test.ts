import { describe, expect, it } from 'vitest'
import { OfflineHeuristicAiAdapter } from './offlineHeuristic'
import { DEFAULT_CATEGORIES } from '@/core/config/defaults'

describe('OfflineHeuristicAiAdapter', () => {
  const adapter = new OfflineHeuristicAiAdapter()

  it('parses hours, minutes, category, relative date, and billable flag', async () => {
    const res = await adapter.parseEntry({
      text: 'logged 2h 15m design review yesterday #billable',
      todayKey: '2026-12-24',
      categories: DEFAULT_CATEGORIES,
    })

    expect(res.durationMinutes).toBe(135)
    expect(res.dateKey).toBe('2026-12-23')
    expect(res.category).toBe('Design')
    expect(res.billable).toBe(true)
    expect(res.confidence).toBe('high')
  })

  it('parses minute-only inputs', async () => {
    const res = await adapter.parseEntry({
      text: '90m API refactor',
      todayKey: '2026-12-24',
      categories: DEFAULT_CATEGORIES,
    })
    expect(res.durationMinutes).toBe(90)
    expect(res.dateKey).toBe('2026-12-24')
    expect(res.category).toBe('Engineering')
  })
})
