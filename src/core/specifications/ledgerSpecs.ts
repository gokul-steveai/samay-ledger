import type { DateKey, LeaveEntry, LeaveType } from '@/core/schemas/domain'

export interface SpecResult {
  allowed: boolean
  reason?: string
}

export function toHolidayDateSet(
  holidays: ReadonlyArray<{ holidayDate: DateKey }>,
): Set<DateKey> {
  return new Set(holidays.map((holiday) => holiday.holidayDate))
}

export function canLogTimeOnDate(input: {
  dateKey: DateKey
  todayKey: DateKey
  isHoliday: boolean
  isOffDay: boolean
  isAdmin: boolean
}): SpecResult {
  if (input.dateKey > input.todayKey) {
    return {
      allowed: false,
      reason: 'Cannot log time for a future date.',
    }
  }
  if ((input.isHoliday || input.isOffDay) && !input.isAdmin) {
    return {
      allowed: false,
      reason: 'Only an Admin can log time on an organization holiday or off day.',
    }
  }
  return { allowed: true }
}

export function canApplyLeave(input: {
  startDateKey: DateKey
  endDateKey: DateKey
  type: LeaveType
  existingLeaves: ReadonlyArray<Pick<LeaveEntry, 'startDateKey' | 'endDateKey'>>
  isOrgOffDay?: boolean
}): SpecResult {
  if (input.type === 'holiday') {
    return {
      allowed: false,
      reason: 'Only an Admin can add organization holidays from the Admin panel.',
    }
  }
  if (input.endDateKey < input.startDateKey) {
    return {
      allowed: false,
      reason: 'Leave end date must be on or after start date.',
    }
  }
  if (input.isOrgOffDay) {
    return {
      allowed: false,
      reason: 'Selected date is already an organization holiday or weekend off day.',
    }
  }
  const overlapping = input.existingLeaves.find(
    (leave) =>
      leave.startDateKey <= input.endDateKey &&
      leave.endDateKey >= input.startDateKey,
  )
  if (overlapping) {
    return {
      allowed: false,
      reason:
        overlapping.startDateKey === overlapping.endDateKey
          ? `Leave is already applied for ${overlapping.startDateKey}.`
          : `Leave overlaps an existing entry (${overlapping.startDateKey} to ${overlapping.endDateKey}).`,
    }
  }
  return { allowed: true }
}
