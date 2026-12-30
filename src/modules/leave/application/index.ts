import { canApplyLeave } from '../domain'
import { listTenantHolidays } from '../infrastructure'
import type { DateKey, LeaveEntry, LeaveType } from '@/core/schemas/domain'

export async function validateLeaveAgainstTenantHolidays(input: {
  startDateKey: DateKey
  endDateKey: DateKey
  type: LeaveType
  existingLeaves: ReadonlyArray<Pick<LeaveEntry, 'startDateKey' | 'endDateKey'>>
}) {
  const holidays = await listTenantHolidays()
  const isOrgHoliday = holidays.some(
    (holiday) =>
      holiday.holidayDate >= input.startDateKey &&
      holiday.holidayDate <= input.endDateKey,
  )
  return canApplyLeave({
    startDateKey: input.startDateKey,
    endDateKey: input.endDateKey,
    type: input.type,
    existingLeaves: input.existingLeaves,
    isOrgOffDay: isOrgHoliday,
  })
}
