import { describe, expect, it } from 'vitest'
import {
  applyLeaveBalanceTx,
  countLeaveDays,
  DEFAULT_LEAVE_BALANCES,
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
})
