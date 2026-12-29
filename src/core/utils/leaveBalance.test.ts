import { describe, expect, it } from 'vitest'
import {
  applyLeaveBalanceTx,
  countLeaveDays,
  DEFAULT_LEAVE_BALANCES,
  isAccrualDue,
} from './leaveBalance'

describe('transactional leave balance engine', () => {
  it('counts full days and half days accurately', () => {
    expect(countLeaveDays('2026-12-21', '2026-12-21', 'pto')).toBe(1)
    expect(countLeaveDays('2026-12-21', '2026-12-23', 'pto')).toBe(3)
    expect(countLeaveDays('2026-12-21', '2026-12-21', 'half_day')).toBe(0.5)
    expect(countLeaveDays('2026-12-23', '2026-12-21', 'pto')).toBe(0)
  })

  it('credits and debits atomically with audit trail', () => {
    const credited = applyLeaveBalanceTx({
      balances: DEFAULT_LEAVE_BALANCES,
      leaveType: 'pto',
      action: 'credit',
      deltaDays: 2,
      reason: 'Monthly accrual',
    })
    expect(credited.ok).toBe(true)
    expect(credited.balances.pto).toBe(17)
    expect(credited.audit?.balanceBefore).toBe(15)
    expect(credited.audit?.balanceAfter).toBe(17)

    const applied = applyLeaveBalanceTx({
      balances: credited.balances,
      leaveType: 'pto',
      action: 'apply',
      deltaDays: -3,
      leaveEntryId: 'lv_123',
      reason: 'Year-end trip',
    })
    expect(applied.ok).toBe(true)
    expect(applied.balances.pto).toBe(14)
    expect(applied.audit?.action).toBe('apply')
    expect(applied.audit?.leaveEntryId).toBe('lv_123')
  })

  it('rejects debit when balance is insufficient', () => {
    const res = applyLeaveBalanceTx({
      balances: { ...DEFAULT_LEAVE_BALANCES, sick: 1 },
      leaveType: 'sick',
      action: 'apply',
      deltaDays: -2,
      reason: 'Medical leave',
    })
    expect(res.ok).toBe(false)
    expect(res.balances.sick).toBe(1)
    expect(res.audit).toBeUndefined()
  })

  it('settles half_day from PTO and skips balance deduction for holiday', () => {
    const halfDay = applyLeaveBalanceTx({
      balances: DEFAULT_LEAVE_BALANCES,
      leaveType: 'half_day',
      action: 'apply',
      deltaDays: -0.5,
      leaveEntryId: 'lv_half',
      reason: 'Half day',
    })
    expect(halfDay.ok).toBe(true)
    expect(halfDay.balances.pto).toBe(14.5)
    expect(halfDay.audit?.leaveType).toBe('pto')

    const holiday = applyLeaveBalanceTx({
      balances: halfDay.balances,
      leaveType: 'holiday',
      action: 'apply',
      deltaDays: -1,
      leaveEntryId: 'lv_hol',
      reason: 'Public holiday',
    })
    expect(holiday.ok).toBe(true)
    expect(holiday.balances.pto).toBe(14.5)
    expect(holiday.audit).toBeUndefined()
  })

  it('evaluates accrual schedule intervals accurately', () => {
    const jan1 = new Date('2026-01-01T00:00:00.000Z')
    const feb1 = new Date('2026-02-01T00:00:00.000Z')
    const apr1 = new Date('2026-04-01T00:00:00.000Z')
    expect(isAccrualDue('monthly', null, jan1)).toBe(true)
    expect(isAccrualDue('monthly', jan1, feb1)).toBe(true)
    expect(isAccrualDue('quarterly', jan1, feb1)).toBe(false)
    expect(isAccrualDue('quarterly', jan1, apr1)).toBe(true)
    expect(isAccrualDue('half_yearly', jan1, apr1)).toBe(false)
    expect(isAccrualDue('annual', jan1, apr1)).toBe(false)
  })
})
