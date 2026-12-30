export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'intern'
export type EmploymentStatus = 'active' | 'onboarding' | 'on_leave' | 'exited'
export type AnnouncementCategory = 'general' | 'policy' | 'event' | 'hr'

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: 'Full-time',
  part_time: 'Part-time',
  contract: 'Contract',
  intern: 'Intern',
}

export const EMPLOYMENT_STATUS_LABELS: Record<EmploymentStatus, string> = {
  active: 'Active',
  onboarding: 'Onboarding',
  on_leave: 'On Leave',
  exited: 'Exited',
}

export const ANNOUNCEMENT_CATEGORY_LABELS: Record<AnnouncementCategory, string> = {
  general: 'General',
  policy: 'Policy',
  event: 'Event',
  hr: 'HR Update',
}

export interface DepartmentRecord {
  id: string
  organizationId: string
  name: string
  code: string
  leadUserId: string | null
  memberCount: number
  createdAt: number
}

export interface EmployeeDirectoryItem {
  userId: string
  name: string
  email: string
  role: string
  isRootAdmin: boolean
  employeeCode: string
  jobTitle: string
  departmentId: string | null
  departmentName: string | null
  managerUserId: string | null
  managerName: string | null
  employmentType: EmploymentType
  employmentStatus: EmploymentStatus
  joinDate: string | null
  birthDate: string | null
  phone: string
  location: string
}

export interface AnnouncementItem {
  id: string
  title: string
  body: string
  category: AnnouncementCategory
  pinned: boolean
  authorName: string | null
  createdAt: number
}

export function buildInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return 'U'
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase()
}
