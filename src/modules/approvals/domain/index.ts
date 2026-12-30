export type RegularizationStatus = 'pending' | 'approved' | 'rejected'

export interface RegularizationItem {
  id: string
  userId: string
  employeeName: string
  employeeEmail: string
  workDate: string
  requestedCheckIn: string
  requestedCheckOut: string
  reason: string
  status: RegularizationStatus
  reviewNote: string
  reviewedAt: number | null
  createdAt: number
}

export function isValidTimeString(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}
