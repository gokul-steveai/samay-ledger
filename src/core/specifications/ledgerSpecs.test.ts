import { describe, expect, it } from 'vitest'
import {
  canApplyLeave,
  canLogTimeOnDate,
  toHolidayDateSet,
} from './ledgerSpecs'
import { resolveAccrualStrategy } from '@/core/strategies/accrualStrategy'

describe('ledger specifications', () => {
  it('converts holiday records into a DateKey set', () => {
    const set = toHolidayDateSet([
      { holidayDate: '2026-12-25' },
      { holidayDate: '2027-01-01' },
    ])
    expect(set.has('2026-12-25')).toBe(true)
    expect(set.has('2026-12-26')).toBe(false)
  })

  it('enforces future-date and off-day logging rules', () => {
    expect(
      canLogTimeOnDate({
        dateKey: '2026-12-31',
        todayKey: '2026-12-30',
        isHoliday: false,
        isOffDay: false,
        isAdmin: true,
      }).allowed,
    ).toBe(false)

    expect(
      canLogTimeOnDate({
        dateKey: '2026-12-25',
        todayKey: '2026-12-30',
        isHoliday: true,
        isOffDay: false,
        isAdmin: false,
      }).allowed,
    ).toBe(false)

    expect(
      canLogTimeOnDate({
        dateKey: '2026-12-25',
        todayKey: '2026-12-30',
        isHoliday: true,
        isOffDay: false,
        isAdmin: true,
      }).allowed,
    ).toBe(true)
  })

  it('validates leave constraints and overlap prevention', () => {
    expect(
      canApplyLeave({
        startDateKey: '2026-12-25',
        endDateKey: '2026-12-25',
        type: 'holiday',
        existingLeaves: [],
      }).allowed,
    ).toBe(false)

    expect(
      canApplyLeave({
        startDateKey: '2026-12-28',
        endDateKey: '2026-12-29',
        type: 'pto',
        existingLeaves: [{ startDateKey: '2026-12-29', endDateKey: '2026-12-30' }],
      }).allowed,
    ).toBe(false)

    expect(
      canApplyLeave({
        startDateKey: '2026-12-26',
        endDateKey: '2026-12-26',
        type: 'pto',
        existingLeaves: [],
        isOrgOffDay: true,
      }).allowed,
    ).toBe(false)

    expect(
      canApplyLeave({
        startDateKey: '2026-12-28',
        endDateKey: '2026-12-28',
        type: 'half_day',
        existingLeaves: [{ startDateKey: '2026-12-29', endDateKey: '2026-12-30' }],
      }).allowed,
    ).toBe(true)
  })
})

describe('accrual strategies', () => {
  it('computes due dates across all supported frequencies', () => {
    const jan1 = new Date('2026-01-01T00:00:00.000Z')
    const apr1 = new Date('2026-04-01T00:00:00.000Z')
    const jul1 = new Date('2026-07-01T00:00:00.000Z')
    const jan1Next = new Date('2027-01-01T00:00:00.000Z')

    expect(resolveAccrualStrategy('monthly').isDue(null, jan1)).toBe(true)
    expect(resolveAccrualStrategy('quarterly').isDue(jan1, apr1)).toBe(true)
    expect(resolveAccrualStrategy('half_yearly').isDue(jan1, apr1)).toBe(false)
    expect(resolveAccrualStrategy('half_yearly').isDue(jan1, jul1)).toBe(true)
    expect(resolveAccrualStrategy('annual').isDue(jan1, jul1)).toBe(false)
    expect(resolveAccrualStrategy('annual').isDue(jan1, jan1Next)).toBe(true)
  })
})
