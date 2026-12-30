export const ROUTES = {
  HOME: '/',
  DASHBOARD: '/dashboard',
  PEOPLE: '/people',
  APPROVALS: '/approvals',
  ADMIN: '/admin',
  MONTHLY: '/monthly',
  LEAVE: '/leave',
  INSIGHTS: '/insights',
  SETTINGS: '/settings',
  LOGIN: '/login',
  SIGNUP: '/signup',
} as const

export const API_ROUTES = {
  HEALTH: '/api/health',
  AI_PARSE_ENTRY: '/api/ai/parse-entry',
  EMAIL_SEND_DIGEST: '/api/email/send-digest',
  EMAIL_TEST: '/api/email/test',
  AUTH_LOGIN: '/api/auth/login',
  AUTH_SIGNUP: '/api/auth/signup',
  AUTH_LOGOUT: '/api/auth/logout',
  AUTH_ME: '/api/auth/me',
  LEDGER_SYNC: '/api/ledger/sync',
  HRMS_PEOPLE: '/api/hrms/people',
  HRMS_DEPARTMENTS: '/api/hrms/departments',
  HRMS_ANNOUNCEMENTS: '/api/hrms/announcements',
  HRMS_REGULARIZATIONS: '/api/hrms/regularizations',
  ADMIN_TIME_SUMMARY: '/api/admin/time-summary',
  ADMIN_TIMESHEETS: '/api/admin/timesheets',
  ADMIN_USERS: '/api/admin/users',
  ADMIN_POLICIES: '/api/admin/policies',
  ADMIN_LEAVES: '/api/admin/leaves',
  ADMIN_ORGANIZATIONS: '/api/admin/organizations',
  ADMIN_INVITATIONS: '/api/admin/invitations',
  ADMIN_HOLIDAYS: '/api/admin/holidays',
  ADMIN_AUDIT_LOGS: '/api/admin/audit-logs',
  ADMIN_EMAIL_TEMPLATES: '/api/admin/email-templates',
  CRON_LEAVE_ACCRUAL: '/api/cron/leave-accrual',
  CRON_SHORT_TIME_ALERT: '/api/cron/short-time-alert',
  AUTH_INVITE: '/api/auth/invite',
  AUTH_SWITCH_ORG: '/api/auth/switch-org',
} as const

export const NAV_LABELS = {
  HOME: 'Home',
  WEEK: 'My Timesheet',
  DASHBOARD: 'Overview',
  PEOPLE: 'Directory',
  APPROVALS: 'Approvals',
  ADMIN: 'HR Admin',
  MONTH: 'Attendance',
  LEAVE: 'Leave',
  REPORTS: 'Reports',
  SETTINGS: 'Settings',
} as const

export const PAGE_COPY = {
  DASHBOARD: {
    title: 'Home',
    description: 'Attendance status, leave balance, holidays, and team updates.',
    logTimeAction: 'My Timesheet',
    reportsAction: 'Reports',
  },
  PEOPLE: {
    title: 'People Directory',
    description: 'Browse employees, departments, and reporting structure across your organization.',
  },
  APPROVALS: {
    title: 'Approvals Inbox',
    description: 'Review leave requests and attendance regularization requests.',
  },
  ADMIN: {
    title: 'HR Administration',
    description: 'Manage employees, leave policies, holidays, timesheets, and organization audit logs.',
    restrictedTitle: 'Admin access required',
    restrictedHint: 'You need an admin role to view this page.',
  },
  REPORTS: {
    title: 'Reports',
    description: 'Create, preview, and email time reports.',
    defaultFooter: 'Sent from Chrono Atelier',
  },
} as const

export const COMMON_COPY = {
  FALLBACK_EMAIL: 'you@example.com',
  SIGN_IN: 'Sign in',
  SIGN_OUT: 'Sign out',
  CHECK_IN: 'Start',
  CHECK_OUT: 'Stop',
} as const
