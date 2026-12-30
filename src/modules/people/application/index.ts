export {
  buildInitials,
  ANNOUNCEMENT_CATEGORY_LABELS,
  EMPLOYMENT_STATUS_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  type AnnouncementCategory,
  type AnnouncementItem,
  type DepartmentRecord,
  type EmployeeDirectoryItem,
  type EmploymentStatus,
  type EmploymentType,
} from '../domain'

export {
  createTenantAnnouncement,
  createTenantDepartment,
  deleteTenantAnnouncement,
  deleteTenantDepartment,
  listTenantAnnouncements,
  listTenantDepartments,
  listTenantDirectory,
  updateDepartment,
  upsertEmployeeProfile,
} from '../infrastructure'
