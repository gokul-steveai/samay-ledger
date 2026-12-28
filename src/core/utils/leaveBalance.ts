import type { LeaveAuditLog, LeaveBalances, LeaveType } from '@/core/schemas/domain'
import { createId, parseDateKey } from './date'

export const DEFAULT_LEAVE_BALANCES: LeaveBalances = {
  pto: 15,
  sick: 10,
  holiday: 0,
  half_day: 4,
}

export function countLeaveDays(
  startDateKey: string,
  endDateKey: string,
  type: LeaveType,
): number {
  if (endDateKey < startDateKey) return 0
  if (type === 'half_day') return 0.5
  const start = parseDateKey(startDateKey)
  const end = parseDateKey(endDateKey)
  const diffDays = Math.round((end.getTime() - start.getTime()) / 86_400_000)
  return Math.max(1, diffDays + 1)
}

export interface BalanceTxResult {
  ok: boolean
  error?: string
  balances: LeaveBalances
  audit?: LeaveAuditLog
}

/**
 * Pure transactional balance transition.
 * Guarantees balance never drops below 0 and emits a complete audit record.
 */
export function applyLeaveBalanceTx(input: {
  balances: LeaveBalances
  leaveType: LeaveType
  action: LeaveAuditLog['action']
  deltaDays: number
  leaveEntryId?: string | null
  reason?: string
}): BalanceTxResult {
  const before = input.balances[input.leaveType]
  const after = Math.round((before + input.deltaDays) * 100) / 100

  if (input.leaveType !== 'holiday' && after < 0) {
    return {
      ok: false,
      error: `Insufficient ${input.leaveType.replace('_', ' ')} balance (${before}d available, ${Math.abs(input.deltaDays)}d requested).`,
      balances: input.balances,
    }
  }

  const nextAfter = Math.max(0, after)
  const nextBalances: LeaveBalances = {
    ...input.balances,
    [input.leaveType]: nextAfter,
  }

  const audit: LeaveAuditLog = {
    id: createId(),
    leaveType: input.leaveType,
    action: input.action,
    deltaDays: input.deltaDays,
    balanceBefore: before,
    balanceAfter: nextAfter,
    leaveEntryId: input.leaveEntryId ?? null,
    reason: (input.reason ?? '').trim() || input.action,
    createdAt: Date.now(),
  }

  return { ok: true, balances: nextBalances, audit }
}
