import type { LeaveAuditLog, LeaveBalances, LeaveType } from '@/core/schemas/domain'
import { createId, parseDateKey } from './date'

export type AccruableLeaveType = 'pto' | 'sick'
export type AccrualFrequency = 'monthly' | 'quarterly' | 'half_yearly' | 'annual'

export const ACCRUAL_FREQUENCY_MONTHS: Record<AccrualFrequency, number> = {
  monthly: 1,
  quarterly: 3,
  half_yearly: 6,
  annual: 12,
}

export const ACCRUAL_FREQUENCY_LABELS: Record<AccrualFrequency, string> = {
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  half_yearly: 'Half-Yearly',
  annual: 'Annual',
}

export const DEFAULT_LEAVE_BALANCES: LeaveBalances = {
  pto: 15,
  sick: 10,
  holiday: 0,
  half_day: 0,
}

export function resolveBalanceBucket(leaveType: LeaveType): AccruableLeaveType | null {
  if (leaveType === 'holiday') return null
  if (leaveType === 'half_day') return 'pto'
  return leaveType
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

export function isAccrualDue(
  frequency: AccrualFrequency,
  lastAccruedAt: Date | null,
  now: Date,
): boolean {
  if (!lastAccruedAt) return true
  const intervalMonths = ACCRUAL_FREQUENCY_MONTHS[frequency]
  const nextDue = new Date(lastAccruedAt.getTime())
  nextDue.setUTCMonth(nextDue.getUTCMonth() + intervalMonths)
  return now.getTime() >= nextDue.getTime()
}

export interface BalanceTxResult {
  ok: boolean
  error?: string
  balances: LeaveBalances
  audit?: LeaveAuditLog
}

export function applyLeaveBalanceTx(input: {
  balances: LeaveBalances
  leaveType: LeaveType
  action: LeaveAuditLog['action']
  deltaDays: number
  leaveEntryId?: string | null
  reason?: string
}): BalanceTxResult {
  const bucket = resolveBalanceBucket(input.leaveType)
  if (!bucket) {
    return {
      ok: true,
      balances: input.balances,
    }
  }

  const before = input.balances[bucket]
  const after = Math.round((before + input.deltaDays) * 100) / 100

  if (after < 0) {
    return {
      ok: false,
      error: `Insufficient ${bucket.toUpperCase()} balance (${before}d available, ${Math.abs(input.deltaDays)}d requested).`,
      balances: input.balances,
    }
  }

  const nextAfter = Math.max(0, after)
  const nextBalances: LeaveBalances = {
    ...input.balances,
    [bucket]: nextAfter,
  }

  const audit: LeaveAuditLog = {
    id: createId(),
    leaveType: bucket,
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
