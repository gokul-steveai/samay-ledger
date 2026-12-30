import type { AccrualFrequency } from '@/core/utils/leaveBalance'

export interface AccrualStrategy {
  readonly frequency: AccrualFrequency
  readonly label: string
  readonly intervalMonths: number
  nextDueDate(lastAccruedAt: Date): Date
  isDue(lastAccruedAt: Date | null, now: Date): boolean
}

function createMonthIntervalStrategy(
  frequency: AccrualFrequency,
  label: string,
  intervalMonths: number,
): AccrualStrategy {
  const nextDueDate = (lastAccruedAt: Date): Date => {
    const due = new Date(lastAccruedAt.getTime())
    due.setUTCMonth(due.getUTCMonth() + intervalMonths)
    return due
  }

  return {
    frequency,
    label,
    intervalMonths,
    nextDueDate,
    isDue(lastAccruedAt, now) {
      if (!lastAccruedAt) return true
      return now.getTime() >= nextDueDate(lastAccruedAt).getTime()
    },
  }
}

export const ACCRUAL_STRATEGIES: Record<AccrualFrequency, AccrualStrategy> = {
  monthly: createMonthIntervalStrategy('monthly', 'Monthly', 1),
  quarterly: createMonthIntervalStrategy('quarterly', 'Quarterly', 3),
  half_yearly: createMonthIntervalStrategy('half_yearly', 'Half-Yearly', 6),
  annual: createMonthIntervalStrategy('annual', 'Annual', 12),
}

export function resolveAccrualStrategy(frequency: AccrualFrequency): AccrualStrategy {
  return ACCRUAL_STRATEGIES[frequency]
}
